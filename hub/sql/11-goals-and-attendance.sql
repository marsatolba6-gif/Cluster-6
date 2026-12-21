-- Apply after backing up public.events. Run in the same transaction as the backup script.
do $$
begin
  if current_setting('hub.events_backup_complete',true) is distinct from 'yes' then
    raise exception 'Back up the event records before this migration.';
  end if;
end $$;

lock table public.events in share mode;

-- Keep the recorded gathering outcomes and existing attendance counts intact.
alter table public.events
  drop constraint events_gathering_status_check,
  add constraint events_gathering_status_check check
    (gathering_status in ('scheduled','held','not_held','skipped','cancelled','disrupted'));

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  year integer not null check (year between 1900 and 2100),
  scope text not null check (scope in ('Emerging','Developing','Equipping','Empowering','Multiplying','Leaders','Disciples','Total')),
  target integer not null check (target between 1 and 100000),
  unique (year,scope)
);
alter table public.goals enable row level security;
revoke all on public.goals from public,anon,authenticated,service_role;
grant select on public.goals to service_role;

create trigger hub_audit after insert or update or delete on public.goals
  for each row execute function public.hub_audit();

create function public.hub_save_goal(p_year integer, p_scope text, p_target integer, p_actor text)
returns void
language plpgsql security definer set search_path='' as $$
begin
  if nullif(btrim(p_actor),'') is null then raise exception 'Missing goal editor'; end if;
  perform set_config('hub.actor',p_actor,true);
  if p_target is null then
    delete from public.goals where year=p_year and scope=p_scope;
  else
    insert into public.goals(year,scope,target) values(p_year,p_scope,p_target)
    on conflict(year,scope) do update set target=excluded.target
      where goals.target is distinct from excluded.target;
  end if;
end $$;
revoke all on function public.hub_save_goal(integer,text,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.hub_save_goal(integer,text,integer,text) to service_role;

notify pgrst,'reload schema';
