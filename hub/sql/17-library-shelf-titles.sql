begin;
set local lock_timeout = '5s';

-- Use the same lock as series moves, order changes, uploads, and folder deletion.
-- Check the full preview before updating titles or writing any audit entries.
create function public.hub_tidy_library_titles(
  p_series uuid, p_actor text, p_expected timestamptz, p_rows jsonb
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  folder public.series%rowtype;
  n integer;
  changed integer;
begin
  if nullif(btrim(p_actor), '') is null or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Choose lessons to tidy.';
  end if;
  n := jsonb_array_length(p_rows);
  if n not between 1 and 1000 then raise exception 'Choose up to 1,000 lessons.'; end if;
  perform pg_advisory_xact_lock(614246,14);
  select * into folder from public.series where id=p_series for update;
  if folder.id is null or folder.updated_at is distinct from p_expected then
    raise exception 'This series changed. Reload it and review the titles again.';
  end if;
  perform id from public.library_items where series_id=p_series and kind='lesson' and deleted_at is null
    order by id for update;
  if n <> (select count(*) from public.library_items where series_id=p_series and kind='lesson' and deleted_at is null)
    or n <> (select count(distinct id) from jsonb_to_recordset(p_rows) as edits(id uuid))
    or n <> (select count(*) from jsonb_to_recordset(p_rows) as edits(id uuid, version uuid, title text)
      join public.library_items l on l.id=edits.id and l.content_version=edits.version
      where l.series_id=p_series and l.kind='lesson' and l.deleted_at is null
        and char_length(btrim(edits.title)) between 1 and 180 and edits.title !~ E'[\r\n]') then
    raise exception 'The lesson list or titles changed. Reload and review the titles again.';
  end if;

  with edits as (
    select l.id, l.title as previous, btrim(e.title) as title
    from jsonb_to_recordset(p_rows) as e(id uuid, title text)
    join public.library_items l on l.id=e.id
    where l.title is distinct from btrim(e.title)
  ), updated as (
    update public.library_items l
    set title=e.title, content_version=gen_random_uuid(), updated_at=clock_timestamp()
    from edits e where l.id=e.id returning l.id, e.previous, l.title
  )
  insert into public.audit_log(actor_email, action, table_name, record_id, summary)
  select p_actor,'update','library_items',id,'Tidied lesson title: ' || previous || ' → ' || title from updated;
  get diagnostics changed = row_count;
  return changed;
end $$;

revoke all on function public.hub_tidy_library_titles(uuid,text,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.hub_tidy_library_titles(uuid,text,timestamptz,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
