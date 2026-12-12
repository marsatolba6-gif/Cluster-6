-- Run as the project owner. Every line should show ok = true.
with checks(item,actual,expected) as (
 select 'announcements',count(*),0 from public.announcements
 union all select 'events',count(*),0 from public.events
 union all select 'lessons',count(*),0 from public.lessons
 union all select 'materials',count(*),0 from public.materials
 union all select 'photos',count(*),0 from public.photos
 union all select 'people',count(*),0 from public.people
 union all select 'level_history',count(*),0 from public.level_history
 union all select 'private bucket',count(*),1 from storage.buckets where id='cluster6-private' and not public
 union all select 'private objects',count(*),0 from storage.objects where bucket_id='cluster6-private'
 union all select 'storage object policies',count(*),0 from pg_policies where schemaname='storage' and tablename='objects'
 union all select 'locked tables',count(*),7
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname in
 ('announcements','events','lessons','materials','photos','people','level_history')
 and c.relrowsecurity and not exists (select 1 from pg_policy p where p.polrelid=c.oid)
 and not has_table_privilege('anon',c.oid,'SELECT, INSERT, UPDATE, DELETE')
 and not has_table_privilege('authenticated',c.oid,'SELECT, INSERT, UPDATE, DELETE')
)
select item,actual,expected,actual=expected as ok from checks order by item;
