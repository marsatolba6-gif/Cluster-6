-- These indexes support the published announcements list, level-filtered roster
-- and dated history for a person. The event date index already exists in 01.
begin;
set local lock_timeout = '5s';
create index if not exists announcements_published_date
  on public.announcements (date desc, id) where is_published;
create index if not exists people_active_name
  on public.people (name, id) where is_active;
create index if not exists people_level_name
  on public.people (level, name, id);
create index if not exists level_history_person_effective_date
  on public.level_history (person_id, effective_date desc, changed_at desc, id);
commit;
