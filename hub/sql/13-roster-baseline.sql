begin;
create table if not exists public.roster_baseline (
  id boolean primary key default true check (id),
  baseline_date date not null,
  import_date date not null,
  person_ids uuid[] not null check (cardinality(person_ids) > 0)
);
alter table public.roster_baseline enable row level security;
revoke all on public.roster_baseline from public, anon, authenticated, service_role;
grant select on public.roster_baseline to service_role;

create or replace function public.hub_roster_baseline_candidate(p_through date)
returns table (import_date date, headcount integer)
language sql stable set search_path = '' as $$
  with boundary as (
    select coalesce(p_through, (max(created_at) at time zone 'Asia/Manila')::date) as day
    from public.people
  )
  select f.day, count(p.id)::integer
  from boundary f left join public.people p
    on p.created_at < ((f.day + 1)::timestamp at time zone 'Asia/Manila')
  group by f.day;
$$;

create or replace function public.hub_set_roster_baseline(
  p_date date, p_import date, p_count integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  existing public.roster_baseline%rowtype;
  candidate record;
  members uuid[];
begin
  if p_date is null or p_date < date '0001-01-01' or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = 'P0001', message = 'Choose a valid baseline date on or before today.';
  end if;
  lock table public.roster_baseline in share row exclusive mode;
  select * into existing from public.roster_baseline where id;
  if found then
    if existing.import_date is distinct from p_import or cardinality(existing.person_ids) is distinct from p_count then
      raise exception using errcode = 'P0001', message = 'The baseline changed. Reload and review it before saving.';
    end if;
    update public.roster_baseline set baseline_date = p_date where id;
    return;
  end if;
  lock table public.people in share mode;
  select * into candidate from public.hub_roster_baseline_candidate(p_import);
  if p_import is null or p_import > (now() at time zone 'Asia/Manila')::date or p_count is null or p_count < 1 or candidate.headcount is distinct from p_count then
    raise exception using errcode = 'P0001', message = 'The first import changed. Reload and review it before saving.';
  end if;
  select array_agg(id order by id) into members from public.people
  where created_at < ((p_import + 1)::timestamp at time zone 'Asia/Manila');
  insert into public.roster_baseline (baseline_date, import_date, person_ids)
  values (p_date, p_import, members);
end;
$$;
revoke all on function public.hub_roster_baseline_candidate(date) from public, anon, authenticated, service_role;
revoke all on function public.hub_set_roster_baseline(date,date,integer) from public, anon, authenticated, service_role;
grant execute on function public.hub_roster_baseline_candidate(date), public.hub_set_roster_baseline(date,date,integer) to service_role;
notify pgrst, 'reload schema';
commit;
