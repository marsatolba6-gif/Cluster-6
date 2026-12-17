-- Run after 03-admin.sql in the existing Cluster 6 project.
begin;
alter table public.people add column roster_version uuid not null default gen_random_uuid();

create function public.bump_roster_version() returns trigger
language plpgsql set search_path='' as $$
begin
 new.roster_version := gen_random_uuid();
 return new;
end $$;
create trigger roster_version before update on public.people
for each row execute function public.bump_roster_version();

create or replace function public.record_level_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.level_history(person_id,from_level,to_level,effective_date)
 values(new.id,old.level,new.level,coalesce(
   nullif(current_setting('hub.effective_date',true),'')::date,
   (now() at time zone 'Asia/Manila')::date));
 return new;
end $$;

create or replace function public.hub_audit() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 verb text:=lower(tg_op);
 actor text:=coalesce(nullif(current_setting('hub.actor',true),''),
   nullif(current_setting('request.headers',true),'')::jsonb->>'x-hub-actor');
 reason text:=nullif(current_setting('hub.reason',true),'');
begin
 if tg_table_name='people' then
   if tg_op='INSERT' and current_setting('hub.import',true)='yes' then
     verb:='import';
   elsif tg_op='UPDATE' then
     if old.is_active is distinct from new.is_active then
       verb:=case when new.is_active then 'restore' else 'archive' end;
     end if;
   end if;
 end if;
 insert into public.audit_log(actor_email,action,table_name,record_id,summary)
 values(actor,verb,tg_table_name,coalesce(new.id,old.id),verb||' · '||tg_table_name||
   coalesce(' · '||reason,''));
 return null;
end $$;

create function public.roster_name(value text) returns text
language sql immutable strict set search_path='' as $$
 select lower(btrim(regexp_replace(value,'[[:space:]]+',' ','g')))
$$;
create index people_roster_name on public.people (public.roster_name(name));

-- This RPC is called only by the server after checking the Admin allow-list.
-- Its changes, level history and audit entries commit together.
create function public.hub_roster(p_action text,p_actor text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 person public.people;
 rows jsonb;
 item jsonb;
 problems jsonb;
 effective date;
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
       when count(*) over(partition by normalized)>1 then 'Name repeats in this batch.'
       when exists(select from public.people p where public.roster_name(p.name)=normalized) then 'Name already exists in the roster (including archived people).'
     end as problem from incoming
   )
   select coalesce(jsonb_object_agg(i,problem) filter(where problem is not null),'{}') into problems from checks;
   if p_action='preview' or problems<>'{}' then return jsonb_build_object('errors',problems); end if;
   perform set_config('hub.actor',p_actor,true);
   perform set_config('hub.import',case when p_action='import' then 'yes' else '' end,true);
   insert into public.people(name,role,level)
   select btrim(regexp_replace(value->>'name','[[:space:]]+',' ','g')),value->>'role',
          nullif(value->>'level','')::public.leadership_level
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
   target:=nullif(item->>'level','')::public.leadership_level;
   if target is distinct from person.level then
     effective:=(item->>'effectiveDate')::date;
     if effective is null or effective>today then
       raise exception using message='Enter an effective date on or before today in Manila.',errcode='P0001';
     end if;
     if target<person.level and item->>'confirmDown' is distinct from 'true' then
       raise exception using message='Confirm the move to a lower level.',errcode='P0001';
     end if;
     perform set_config('hub.effective_date',effective::text,true);
   end if;
   update public.people set name=btrim(regexp_replace(item->>'name','[[:space:]]+',' ','g')),
     role=item->>'role',level=target where id=person.id returning * into person;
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
revoke all on function public.bump_roster_version(),public.roster_name(text),
 public.hub_roster(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.roster_name(text),public.hub_roster(text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
