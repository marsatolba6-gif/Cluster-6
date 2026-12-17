-- Run once in the existing Cluster 6 project after migrations 03 through 05.
begin;

create table public.quarter_snapshots (
  id uuid primary key default gen_random_uuid(),
  year integer not null,
  quarter integer not null check (quarter between 1 and 4),
  captured_at timestamptz not null default clock_timestamp(),
  captured_by text not null,
  active_total integer not null check (active_total >= 0),
  counts jsonb not null
);
create index quarter_snapshots_latest on public.quarter_snapshots (year desc, quarter desc, captured_at desc);
alter table public.quarter_snapshots enable row level security;
revoke all on public.quarter_snapshots from public, anon, authenticated, service_role;
grant select on public.quarter_snapshots to service_role;

-- A snapshot is immutable. Each capture records the active roster at that instant.
create function public.hub_capture_quarter(p_actor text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  captured public.quarter_snapshots;
  now_at timestamptz := clock_timestamp();
  tally jsonb;
  active integer;
begin
  with matrix as (
    select r.role, l.level, count(p.id)::integer n
    from (values ('Leader'),('Disciple')) r(role)
    cross join (values ('Emerging'),('Developing'),('Equipping'),('Empowering'),
      ('Multiplying'),('Unassigned')) l(level)
    left join public.people p on p.is_active and p.role=r.role
      and coalesce(p.level::text,'Unassigned')=l.level
    group by r.role,l.level
  ), subtotals as (
    select role,jsonb_object_agg(level,n) levels,sum(n) total from matrix group by role
  )
  select jsonb_object_agg(role,levels),coalesce(sum(total),0)::integer
  into tally,active from subtotals;

  insert into public.quarter_snapshots(year,quarter,captured_by,captured_at,active_total,counts)
  values(extract(year from now_at at time zone 'Asia/Manila'),
    extract(quarter from now_at at time zone 'Asia/Manila'),p_actor,now_at,active,tally)
  returning * into captured;

  insert into public.audit_log(actor_email,action,table_name,record_id,summary)
  values(p_actor,'snapshot','quarter_snapshots',captured.id,
    'Captured '||captured.year||' Q'||captured.quarter||' · '||active||' active');
  return to_jsonb(captured);
end $$;

-- Include changes to the person's record and to any of their level history rows.
create function public.hub_activity(p_table text,p_person text,p_actor text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc,page.id desc),'[]')
  from (
    select a.id,a.actor_email,a.action,a.table_name,a.record_id,a.summary,a.created_at,p.name as person_name
    from public.audit_log a
    left join public.level_history h on a.table_name='level_history' and a.record_id=h.id
    left join public.people p on p.id=case when a.table_name='people' then a.record_id else h.person_id end
    where (p_table is null or a.table_name=p_table)
      and (p_person is null or p.id::text=p_person or strpos(lower(p.name),lower(p_person))>0)
      and (p_actor is null or strpos(lower(a.actor_email),lower(p_actor))>0)
    order by a.created_at desc,a.id desc
    limit 31 offset greatest(p_offset,0)
  ) page
$$;

-- Return issue counts only. The roster and content editors hold the records.
create function public.hub_quality() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'duplicate_names',(
      select count(*) from (
        select public.roster_name(name) from public.people
        group by 1 having count(*)>1
      ) duplicates
    ),
    'missing_event_location',(select count(*) from public.events where btrim(location)=''),
    'missing_lesson_leader',(select count(*) from public.lessons where btrim(leader_name)=''),
    'missing_material_category',(select count(*) from public.materials where btrim(category)=''),
    'missing_photo_caption',(select count(*) from public.photos where btrim(caption)=''),
    'future_photos',(select count(*) from public.photos where taken_on>(now() at time zone 'Asia/Manila')::date),
    'future_level_changes',(select count(*) from public.level_history where effective_date>(now() at time zone 'Asia/Manila')::date),
    'future_roster_creation',(select count(*) from public.people where created_at>now()),
    'inverted_events',(select count(*) from public.events where ends_at<=((date+start_time) at time zone 'Asia/Manila'))
  )
$$;

revoke all on function public.hub_capture_quarter(text),public.hub_activity(text,text,text,integer),
  public.hub_quality() from public,anon,authenticated,service_role;
grant execute on function public.hub_capture_quarter(text),public.hub_activity(text,text,text,integer),
  public.hub_quality() to service_role;
notify pgrst,'reload schema';
commit;
