-- Export series, library_items, hub_library_uploads, lessons and materials to CSV first.
begin;
set local lock_timeout = '5s';

update storage.buckets
set allowed_mime_types = array(
  select distinct unnest(allowed_mime_types ||
    array['application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
)
where id = 'cluster6-library' and allowed_mime_types is not null;

create table public.hub_series_batches (
  id uuid primary key,
  series_id uuid not null references public.series(id),
  actor_email text not null,
  items uuid[] not null check (cardinality(items) between 1 and 100),
  saved uuid[] not null default '{}',
  published boolean not null,
  created_at timestamptz not null default now()
);
alter table public.hub_series_batches enable row level security;
revoke all on public.hub_series_batches from public,anon,authenticated,service_role;
grant select on public.hub_series_batches to service_role;

create function public.hub_start_series_batch(
  p_batch uuid, p_series uuid, p_actor text, p_items uuid[], p_published boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  existing public.hub_series_batches%rowtype;
begin
  perform pg_advisory_xact_lock(614246, 14);
  select * into existing from public.hub_series_batches where id=p_batch;
  if found then
    if existing.series_id=p_series and existing.actor_email=p_actor
      and existing.items=p_items and existing.published=p_published then return; end if;
    raise exception 'This batch changed. Start a new batch.';
  end if;
  if p_actor is null or p_published is null
    or coalesce(cardinality(p_items),0) not between 1 and 100
    or (select count(distinct i) from unnest(p_items) i) <> cardinality(p_items)
    or exists (select 1 from public.library_items where id=any(p_items))
    or not exists (select 1 from public.series where id=p_series) then
    raise exception 'Choose a series and up to 100 new lessons.';
  end if;
  insert into public.hub_series_batches(id,series_id,actor_email,items,published)
  values(p_batch,p_series,p_actor,p_items,p_published);
  insert into public.audit_log(actor_email,action,table_name,record_id,summary)
  values(p_actor,'upload','series',p_series,'Started lesson batch · ' || cardinality(p_items) || ' planned');
end $$;

create function public.hub_save_series_lesson(
  p_batch uuid,p_id uuid,p_actor text,p_fields jsonb,p_file uuid,p_preview uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare
  batch public.hub_series_batches%rowtype;
  next_order integer;
begin
  perform pg_advisory_xact_lock(614246, 14);
  select * into batch from public.hub_series_batches where id=p_batch and actor_email=p_actor for update;
  if not found or not coalesce(p_id=any(batch.items),false) then
    raise exception 'The lesson does not belong to this upload batch.';
  end if;
  if p_id=any(batch.saved) then return; end if;
  select coalesce(max(series_order),0)+1 into next_order
    from public.library_items where series_id=batch.series_id and deleted_at is null;
  perform public.hub_library_change(p_id,null,p_actor,'save',
    p_fields || jsonb_build_object('kind','lesson','is_published',batch.published,'is_pinned',false),
    p_file,p_preview);
  update public.library_items set series_id=batch.series_id,series_order=next_order where id=p_id;
  update public.hub_series_batches set saved=array_append(saved,p_id) where id=p_batch;
  -- Keep the reviewed relative order even if the three upload workers finish out of order.
  with ordered as (
    select id, row_number() over (order by array_position(batch.items,id)) as n,
      row_number() over (order by series_order,id) as slot,
      series_order
    from public.library_items where id=any(array_append(batch.saved,p_id))
      and series_id=batch.series_id and deleted_at is null
  )
  update public.library_items i set series_order=s.series_order,
      content_version=gen_random_uuid()
  from ordered r join ordered s on s.slot=r.n
  where i.id=r.id and i.series_order is distinct from s.series_order;
end $$;

revoke all on function public.hub_start_series_batch(uuid,uuid,text,uuid[],boolean),
  public.hub_save_series_lesson(uuid,uuid,text,jsonb,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.hub_start_series_batch(uuid,uuid,text,uuid[],boolean),
  public.hub_save_series_lesson(uuid,uuid,text,jsonb,uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
