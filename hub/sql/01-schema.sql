-- Run once in a NEW Supabase project. A conflicting table aborts the transaction.
begin;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  body text not null,
  date date not null,
  is_important boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  date date not null,
  start_time time not null,
  location text not null,
  description text not null default '',
  -- Retain the previous site's end time, including overnight events.
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > ((date + start_time) at time zone 'Asia/Manila'))
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  lesson_date date not null,
  quarter text generated always as ('Q' || extract(quarter from lesson_date)::int::text) stored,
  year integer generated always as (extract(year from lesson_date)::integer) stored,
  leader_name text not null,
  summary text not null default '',
  link_url text check (link_url ~ '^https://[^/[:space:]]+'),
  storage_path text unique,
  created_at timestamptz not null default now(),
  check (num_nonnulls(link_url,storage_path) = 1)
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  description text not null default '',
  category text not null,
  type text not null check (type in ('PDF','Video','Link','Other')),
  url text check (url ~ '^https://[^/[:space:]]+'),
  storage_path text unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (num_nonnulls(url,storage_path) = 1)
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  event_title text not null check (btrim(event_title) <> ''),
  caption text not null default '',
  alt_text text not null default '',
  storage_path text not null unique,
  taken_on date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create type public.leadership_level as enum
  ('Emerging','Developing','Equipping','Empowering','Multiplying');

create table public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  role text not null check (role in ('Leader','Disciple')),
  level public.leadership_level,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.level_history (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete restrict,
  from_level public.leadership_level,
  to_level public.leadership_level,
  changed_at timestamptz not null default clock_timestamp(),
  check (from_level is distinct from to_level)
);
create index history_person_date on public.level_history(person_id,changed_at);
create index events_schedule on public.events(date,start_time);

create function public.record_level_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.level_history(person_id,from_level,to_level)
    values(new.id,old.level,new.level);
  return new;
end;
$$;
revoke all on function public.record_level_change() from public,anon,authenticated,service_role;
create trigger people_level_changed after update of level on public.people
for each row when (old.level is distinct from new.level)
execute function public.record_level_change();

-- No anonymous or authenticated client policies. Explicit grants also work
-- in projects that do not automatically expose newly created tables.
do $$
declare t text;
begin
  foreach t in array array['announcements','events','lessons','materials','photos','people','level_history'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public,anon,authenticated,service_role',t);
    execute format('grant select on public.%I to service_role',t);
    if t <> 'level_history' then
      execute format('grant insert,update on public.%I to service_role',t);
    end if;
    if t not in ('people','level_history') then
      execute format('grant delete on public.%I to service_role',t);
    end if;
  end loop;
end;
$$;
-- Block accidental dashboard deletes as well. Use is_active = false.
create function public.require_archive() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Archive the person by setting is_active to false.';
end;
$$;
revoke all on function public.require_archive() from public,anon,authenticated,service_role;
create trigger archive_instead before delete on public.people
for each row execute function public.require_archive();
notify pgrst, 'reload schema';
commit;
