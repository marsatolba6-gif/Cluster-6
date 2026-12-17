-- Phase A. Run once in the existing Cluster 6 Supabase project.
begin;
alter table public.level_history add column effective_date date;
update public.level_history set effective_date=(changed_at at time zone 'Asia/Manila')::date;
alter table public.level_history alter column effective_date set not null,
  alter column effective_date set default ((now() at time zone 'Asia/Manila')::date);

create table public.audit_log (
 id uuid primary key default gen_random_uuid(), actor_email text,
 action text not null, table_name text not null, record_id uuid not null,
 summary text not null, created_at timestamptz not null default clock_timestamp()
);
create index audit_time on public.audit_log(created_at desc);
create table public.hub_sessions (
 token_hash text primary key check(length(token_hash)=64),
 user_id uuid not null references auth.users(id) on delete cascade,
 email text not null, last_seen timestamptz not null default now()
);
create index session_time on public.hub_sessions(last_seen);
create table public.hub_attempts (
 bucket text primary key, started timestamptz not null, attempts int not null
);

-- One atomic, shared fixed window for each source and mailbox.
create function public.hub_attempt(p_bucket text,p_limit int) returns boolean
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 delete from public.hub_attempts where started < now()-interval '15 minutes';
 insert into public.hub_attempts as a values(p_bucket,now(),1)
 on conflict(bucket) do update set attempts=a.attempts+1 returning attempts into n;
 return n<=p_limit;
end $$;

-- Expired sessions cannot be revived. Check email ownership and bans again.
create function public.hub_identity(p_hash text,p_touch boolean) returns text
language plpgsql security definer set search_path='' as $$
declare address text;
begin
 select s.email into address from public.hub_sessions s join auth.users u on s.user_id=u.id
 where s.token_hash=p_hash and s.last_seen>now()-interval '12 hours'
 and u.email_confirmed_at is not null and lower(u.email)=s.email
 and (u.banned_until is null or u.banned_until<=now()) and u.deleted_at is null
 for update of s;
 if address is not null and p_touch then
   update public.hub_sessions set last_seen=now() where token_hash=p_hash;
 end if;
 return address;
end $$;

-- The service client attaches the verified actor to content writes.
-- Owner/maintenance changes have a null email. Never invent an identity.
create function public.hub_audit() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 verb text:=lower(tg_op);
 actor text:=nullif(current_setting('request.headers',true),'')::jsonb->>'x-hub-actor';
begin
 if tg_table_name='people' and tg_op='UPDATE' then
   if old.is_active is distinct from new.is_active then
     verb:=case when new.is_active then 'restore' else 'archive' end;
   end if;
 end if;
 insert into public.audit_log(actor_email,action,table_name,record_id,summary)
 values(actor,verb,tg_table_name,coalesce(new.id,old.id),verb||' · '||tg_table_name);
 return null;
end $$;

do $$
declare t text;
begin
 foreach t in array array['people','level_history','announcements','events','lessons','materials','photos','audit_log','hub_attempts','hub_sessions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  if exists(select from pg_policies where schemaname='public' and tablename=t) then
    raise exception 'Review unexpected policies on % before installing',t;
  end if;
  if t not in ('audit_log','hub_attempts','hub_sessions') then
   execute format('create trigger hub_audit after insert or update or delete on public.%I for each row execute function public.hub_audit()',t);
  end if;
 end loop;
end $$;
revoke all on public.audit_log,public.hub_sessions,public.hub_attempts from service_role;
grant select on public.audit_log to service_role;
grant select,insert,delete on public.hub_sessions to service_role;

-- Aggregate in Postgres so names, file paths and drafts never reach the shell.
create function public.hub_overview() returns jsonb
language sql stable security invoker set search_path='' as $$
with stats(kind,n,last_date) as (
 select 'people',count(*),max(created_at) from public.people
 union all select 'level_history',count(*),max(changed_at) from public.level_history
 union all select 'announcements',count(*),max(created_at) from public.announcements
 union all select 'events',count(*),max(created_at) from public.events
 union all select 'lessons',count(*),max(created_at) from public.lessons
 union all select 'materials',count(*),max(created_at) from public.materials
 union all select 'photos',count(*),max(created_at) from public.photos
 union all select 'audit_log',count(*),max(created_at) from public.audit_log
), edits as (select table_name,max(created_at) at_time from public.audit_log group by table_name)
select jsonb_build_object('stats',(select jsonb_object_agg(kind,jsonb_build_object(
 'count',n,'last',greatest(last_date,at_time))) from stats left join edits on kind=table_name),
 'needs',jsonb_build_object(
 'people',(select count(*) from public.people where is_active and level is null),
 'events',(select count(*) from public.events where (date+start_time) at time zone 'Asia/Manila'>=now() and nullif(btrim(location),'') is null),
 'lessons',(select count(*) from public.lessons where nullif(btrim(link_url),'') is null and nullif(btrim(storage_path),'') is null),
 'materials',(select count(*) from public.materials where nullif(btrim(category),'') is null),
 'announcements',(select count(*) from public.announcements where not is_published)))
$$;
revoke all on function public.hub_audit(),public.hub_attempt(text,int),public.hub_identity(text,boolean),public.hub_overview() from public,anon,authenticated,service_role;
grant execute on function public.hub_attempt(text,int),public.hub_identity(text,boolean),public.hub_overview() to service_role;
notify pgrst,'reload schema';
commit;
