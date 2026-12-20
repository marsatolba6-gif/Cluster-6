-- Run once after 04-roster.sql in the existing Cluster 6 project.
-- Legacy rows keep their original Manila creation date as the reporting fallback.
begin;
alter table public.people add column on_roster_since date;
alter table public.level_history add column is_starting_level boolean not null default false,
  add constraint valid_starting_level check (not is_starting_level or (from_level is null and to_level is not null));
create unique index one_starting_level_per_person on public.level_history(person_id) where is_starting_level;

create function public.validate_roster_since() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.on_roster_since:=coalesce(new.on_roster_since,(new.created_at at time zone 'Asia/Manila')::date);
 if new.on_roster_since>(now() at time zone 'Asia/Manila')::date then
   raise exception using message='On roster since cannot be a future date.',errcode='P0001';
 end if;
 if tg_op='UPDATE' then
   if new.on_roster_since is distinct from coalesce(old.on_roster_since,(old.created_at at time zone 'Asia/Manila')::date)
      and exists(select from public.level_history h where h.person_id=old.id
        and not h.is_starting_level and h.effective_date<new.on_roster_since) then
     raise exception using message='On roster since cannot be after an existing level change.',errcode='P0001';
   end if;
 end if;
 return new;
end $$;
create trigger validate_roster_since before insert or update of on_roster_since on public.people
for each row execute function public.validate_roster_since();

create function public.record_starting_level() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   if new.level is not null then
     insert into public.level_history(person_id,from_level,to_level,effective_date,is_starting_level)
     values(new.id,null,new.level,new.on_roster_since,true);
   end if;
 elsif new.on_roster_since is distinct from old.on_roster_since then
   update public.level_history set effective_date=new.on_roster_since
   where person_id=new.id and is_starting_level;
 end if;
 return new;
end $$;
create trigger people_starting_level after insert or update of on_roster_since on public.people
for each row execute function public.record_starting_level();

create or replace function public.hub_roster(p_action text,p_actor text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 person public.people;
 rows jsonb;
 item jsonb;
 problems jsonb;
 effective date;
 roster_since date;
 today date:=(now() at time zone 'Asia/Manila')::date;
 reason text:=btrim(p_data->>'reason');
 target public.leadership_level;
begin
 if p_action in ('create','preview','import') then
   rows:=case when p_action='create' then jsonb_build_array(p_data) else p_data->'rows' end;
   if coalesce(jsonb_typeof(rows),'')<>'array' or jsonb_array_length(rows) not between 1 and 250 then
     raise exception using message='Enter between 1 and 250 people.',errcode='P0001';
   end if;
   if p_action<>'preview' then
     lock table public.people in share row exclusive mode;
   end if;
   with incoming as (
     select value as row,ordinality as i,public.roster_name(value->>'name') as normalized
     from jsonb_array_elements(rows) with ordinality
   ), checks as (
     select i,case
       when coalesce(length(normalized),0) not between 1 and 160 then 'Enter a name of 1–160 characters.'
       when coalesce(row->>'role','') not in ('Leader','Disciple') then 'Choose Leader or Disciple.'
       when coalesce(row->>'level','') not in ('','Emerging','Developing','Equipping','Empowering','Multiplying') then 'Choose a valid level.'
       when nullif(row->>'onRosterSince','')::date>today then 'On roster since cannot be a future date.'
       when count(*) over(partition by normalized)>1 then 'Name repeats in this batch.'
       when exists(select from public.people p where public.roster_name(p.name)=normalized) then 'Name already exists in the roster (including archived people).'
     end as problem from incoming
   )
   select coalesce(jsonb_object_agg(i,problem) filter(where problem is not null),'{}') into problems from checks;
   if p_action='preview' or problems<>'{}' then return jsonb_build_object('errors',problems); end if;
   perform set_config('hub.actor',p_actor,true);
   perform set_config('hub.import',case when p_action='import' then 'yes' else '' end,true);
   insert into public.people(name,role,level,on_roster_since)
   select btrim(regexp_replace(value->>'name','[[:space:]]+',' ','g')),value->>'role',
          nullif(value->>'level','')::public.leadership_level,
          coalesce(nullif(value->>'onRosterSince','')::date,today)
   from jsonb_array_elements(rows);
   return jsonb_build_object('count',jsonb_array_length(rows));
 end if;

 if p_action not in ('edit','archive','restore') then
   raise exception using message='Unknown roster action.',errcode='P0001';
 end if;
 lock table public.people in share row exclusive mode;
 select * into person from public.people where id=(p_data->>'id')::uuid for update;
 if not found or person.roster_version is distinct from (p_data->>'version')::uuid then
   raise exception using message='This record changed. Reload the roster and try again.',errcode='P0001';
 end if;
 perform set_config('hub.actor',p_actor,true);

 if p_action='edit' then
   item:=p_data;
   if coalesce(length(public.roster_name(item->>'name')),0) not between 1 and 160
      or coalesce(item->>'role','') not in ('Leader','Disciple') then
     raise exception using message='Enter a name and a valid role.',errcode='P0001';
   end if;
   if public.roster_name(person.name)<>public.roster_name(item->>'name') and exists(
      select from public.people p where p.id<>person.id and public.roster_name(p.name)=public.roster_name(item->>'name')) then
     raise exception using message='That name already exists in the roster.',errcode='P0001';
   end if;
   roster_since:=coalesce(nullif(item->>'onRosterSince','')::date,person.on_roster_since,
     (person.created_at at time zone 'Asia/Manila')::date);
   target:=nullif(item->>'level','')::public.leadership_level;
   if target is distinct from person.level then
     effective:=coalesce(nullif(item->>'effectiveDate','')::date,today);
     if effective>today then
       raise exception using message='Enter an effective date on or before today in Manila.',errcode='P0001';
     end if;
     if effective<roster_since then
       raise exception using message='The effective date cannot be before On roster since.',errcode='P0001';
     end if;
     if target<person.level and item->>'confirmDown' is distinct from 'true' then
       raise exception using message='Confirm the move to a lower level.',errcode='P0001';
     end if;
     perform set_config('hub.effective_date',effective::text,true);
   end if;
   update public.people set name=btrim(regexp_replace(item->>'name','[[:space:]]+',' ','g')),
     role=item->>'role',level=target,on_roster_since=roster_since where id=person.id returning * into person;
 else
   if coalesce(length(reason),0) not between 1 and 500 then
     raise exception using message='Enter a reason of 1–500 characters.',errcode='P0001';
   end if;
   if person.is_active=(p_action='restore') then
     raise exception using message='That status is already set.',errcode='P0001';
   end if;
   perform set_config('hub.reason',reason,true);
   update public.people set is_active=(p_action='restore') where id=person.id returning * into person;
 end if;
 return to_jsonb(person);
end $$;
revoke all on function public.validate_roster_since(),public.record_starting_level() from public,anon,authenticated,service_role;
revoke all on function public.hub_roster(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.hub_roster(text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
