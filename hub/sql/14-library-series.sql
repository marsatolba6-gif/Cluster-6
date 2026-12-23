-- Export library_items, lessons, materials and hub_library_uploads to CSV first.
begin;
set local lock_timeout = '5s';

create table public.series (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  slug text not null unique check (char_length(slug) <= 120 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '' check (char_length(description) <= 280),
  speaker text check (char_length(speaker) between 1 and 120),
  cover_path text check (cover_path ~ ('^series/' || id || '/[a-f0-9-]{36}[.](jpg|png|webp)$')),
  is_published boolean not null default false,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.series enable row level security;
revoke all on public.series from public, anon, authenticated, service_role;
grant select on public.series to service_role;

alter table public.library_items
  add column series_id uuid references public.series(id),
  add column series_order integer,
  add constraint library_series_order_check check (
    (series_id is null and series_order is null)
    or (series_id is not null and series_order is not null and series_order > 0)
  );
create index library_series_order_idx on public.library_items(series_id, series_order, id)
  where deleted_at is null;
create view public.library_public_items with (security_invoker = true) as
  select l.*
  from public.library_items l left join public.series s on s.id = l.series_id
  where l.is_published and l.deleted_at is null
    and (l.series_id is null or s.is_published);
revoke all on public.library_public_items from public, anon, authenticated, service_role;
grant select on public.library_public_items to service_role;

create function public.hub_series_change(
  p_id uuid, p_actor text, p_action text, p_fields jsonb, p_items uuid[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  n integer := coalesce(cardinality(p_items), 0);
  tail integer;
  target public.series%rowtype;
  current_order uuid[];
begin
  if nullif(btrim(p_actor), '') is null or p_action not in ('create','edit','move','remove','reorder') then
    raise exception using errcode = 'P0001', message = 'Choose a valid series action.';
  end if;
  perform pg_advisory_xact_lock(614246, 14);
  if p_action <> 'create' and p_id is not null then
    select * into target from public.series where id = p_id for update;
    if not found then raise exception using errcode = 'P0001', message = 'Series unavailable.'; end if;
  end if;
  if p_action in ('create','edit') then
    if p_action = 'create' then
      insert into public.series(id,title,slug,description,speaker,cover_path,is_published,sort_order)
      values(p_id,p_fields->>'title',p_fields->>'slug',p_fields->>'description',p_fields->>'speaker',
        p_fields->>'cover_path',(p_fields->>'is_published')::boolean,(p_fields->>'sort_order')::integer);
    else
      if target.updated_at is distinct from (p_fields->>'expected')::timestamptz then
        raise exception using errcode = 'P0001', message = 'This series changed. Reload and try again.';
      end if;
      update public.series set title=p_fields->>'title', description=p_fields->>'description',
        speaker=p_fields->>'speaker', cover_path=coalesce(p_fields->>'cover_path',cover_path),
        is_published=(p_fields->>'is_published')::boolean, sort_order=(p_fields->>'sort_order')::integer,
        updated_at=clock_timestamp() where id=p_id;
    end if;
  end if;
  if n > 0 or p_action in ('move','remove','reorder') then
    if n not between 1 and 500 or n <> (select count(distinct i) from unnest(p_items) i)
        or (p_action <> 'remove' and p_id is null) then
      raise exception using errcode = 'P0001', message = 'Select between 1 and 500 distinct items.';
    end if;
    perform id from public.library_items where id=any(p_items) order by id for update;
    if n <> (select count(*) from public.library_items where id=any(p_items) and deleted_at is null
        and (p_action <> 'remove' or series_id is not null)) then
      raise exception using errcode = 'P0001', message = 'Some selected items changed. Reload and try again.';
    end if;
    if p_action = 'reorder' then
      select coalesce(array_agg(id order by series_order,id),array[]::uuid[]) into current_order
      from public.library_items where series_id=p_id and deleted_at is null;
      if cardinality(current_order) <> n or not (current_order @> p_items) or
          to_jsonb(current_order) is distinct from p_fields->'order' then
        raise exception using errcode = 'P0001', message = 'The series order changed. Reload and try again.';
      end if;
    end if;
    select coalesce(max(series_order),0) into tail from public.library_items
      where series_id=p_id and deleted_at is null and not (id=any(p_items));
    update public.library_items l
    set series_id=case when p_action='remove' then null else p_id end,
        series_order=case when p_action='remove' then null else tail + m.position::integer end,
        content_version=gen_random_uuid()
    from unnest(p_items) with ordinality m(id,position) where l.id=m.id;
  end if;
  if p_action = 'remove' then
    insert into public.audit_log(actor_email, action, table_name, record_id, summary)
    select p_actor, 'remove', 'library_items', i, 'Removed from series' from unnest(p_items) i;
  else
    insert into public.audit_log(actor_email, action, table_name, record_id, summary)
    values (p_actor, p_action, 'series', p_id, p_action || ' series · ' || n || ' items');
  end if;
  return p_id;
end;
$$;
revoke all on function public.hub_series_change(uuid,text,text,jsonb,uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.hub_series_change(uuid,text,text,jsonb,uuid[]) to service_role;
notify pgrst, 'reload schema';
commit;
