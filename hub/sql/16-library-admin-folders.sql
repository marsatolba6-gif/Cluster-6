begin;
set local lock_timeout = '5s';

-- Keep the item save and folder assignment in the same transaction. This also
-- lets the compact picker move one record without overwriting its contents.
create function public.hub_library_folder_item(
  p_id uuid, p_version uuid, p_actor text, p_action text, p_fields jsonb,
  p_file uuid, p_preview uuid, p_series uuid, p_new_title text, p_new_slug text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item public.library_items%rowtype;
  target uuid := p_series;
  result jsonb;
begin
  if nullif(btrim(p_actor), '') is null or p_action not in ('save','move')
     or (p_series is not null and p_new_title is not null) then
    raise exception 'Choose a valid Library action.';
  end if;
  perform pg_advisory_xact_lock(614246,14);
  select * into item from public.library_items where id=p_id for update;
  if (item.id is not null and (item.content_version is distinct from p_version or item.deleted_at is not null))
     or (item.id is null and (p_version is not null or p_action='move')) then
    raise exception 'This item changed. Reload the Library and try again.';
  end if;
  if p_new_title is not null then
    target := gen_random_uuid();
    perform public.hub_series_change(target,p_actor,'create',
      jsonb_build_object('title',p_new_title,'slug',p_new_slug||'-'||left(target::text,8),
      'description','','sort_order',0,'is_published',false),array[]::uuid[]);
  end if;
  if p_action='save' then
    result := public.hub_library_change(p_id,p_version,p_actor,'save',p_fields,p_file,p_preview);
  end if;
  if item.series_id is distinct from target then
    if target is null then
      if p_action='move' and item.is_published and exists
        (select 1 from public.series where id=item.series_id and not is_published) then
        perform public.hub_library_change(p_id,p_version,p_actor,'publish','{}',null,null);
      end if;
      perform public.hub_series_change(null,p_actor,'remove','{}',array[p_id]);
    else
      perform public.hub_series_change(target,p_actor,'move','{}',array[p_id]);
    end if;
  end if;
  select content_version,is_published,is_pinned into item.content_version,item.is_published,item.is_pinned
    from public.library_items where id=p_id;
  return jsonb_build_object('id',p_id,'version',item.content_version,
    'published',item.is_published,'pinned',item.is_pinned,'series',target);
end $$;

create function public.hub_library_delete_folder(
  p_id uuid,p_actor text,p_expected timestamptz,p_delete_items boolean,p_title text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  folder public.series%rowtype;
  affected integer;
  stamp timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(614246,14);
  select * into folder from public.series where id=p_id for update;
  if nullif(btrim(p_actor),'') is null or folder.id is null
    or folder.updated_at is distinct from p_expected or p_delete_items is null then
    raise exception 'This series changed. Reload and try again.';
  end if;
  if p_delete_items and folder.title is distinct from p_title then
    raise exception 'Type the series name exactly to confirm.';
  end if;
  with detached as (
    update public.library_items
    set series_id=null,series_order=null,content_version=gen_random_uuid(),updated_at=stamp,
      deleted_at=case when p_delete_items then coalesce(deleted_at,stamp) else deleted_at end,
      is_published=case when not folder.is_published then false else is_published end
    where series_id=p_id
    returning id
  )
  insert into public.audit_log(actor_email,action,table_name,record_id,summary)
  select p_actor,case when p_delete_items then 'delete' else 'remove' end,'library_items',id,
    case when p_delete_items then 'Deleted with series' else 'Kept as a single item' end from detached;
  get diagnostics affected = row_count;
  delete from public.hub_series_batches where series_id=p_id;
  delete from public.series where id=p_id;
  insert into public.audit_log(actor_email,action,table_name,record_id,summary)
  values(p_actor,'delete','series',p_id,
    case when p_delete_items then 'Deleted series and items · ' else 'Deleted series, kept items · ' end || affected);
end $$;

create function public.hub_library_group_category(
  p_id uuid,p_actor text,p_category text,p_slug text,p_items uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target uuid := p_id;
  n integer := coalesce(cardinality(p_items),0);
begin
  perform pg_advisory_xact_lock(614246,14);
  if n not between 1 and 500 or char_length(p_category) not between 1 and 160 then
    raise exception 'Choose a category with up to 500 single items.';
  end if;
  perform id from public.library_items where id=any(p_items) order by id for update;
  if n <> (select count(*) from public.library_items
    where id=any(p_items) and series_id is null and deleted_at is null and category=p_category) then
    raise exception 'These items changed. Reload the Library and try again.';
  end if;
  if target is null then
    target := gen_random_uuid();
    perform public.hub_series_change(target,p_actor,'create',
      jsonb_build_object('title',p_category,'slug',p_slug||'-'||left(target::text,8),
      'description','','sort_order',0,'is_published',true),p_items);
  else
    if not exists (select 1 from public.series where id=target and title=p_category) then
      raise exception 'This series changed. Reload the Library and try again.';
    end if;
    perform public.hub_series_change(target,p_actor,'move','{}',p_items);
  end if;
  return target;
end $$;

revoke all on function public.hub_library_folder_item(uuid,uuid,text,text,jsonb,uuid,uuid,uuid,text,text),
  public.hub_library_delete_folder(uuid,text,timestamptz,boolean,text),
  public.hub_library_group_category(uuid,text,text,text,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.hub_library_folder_item(uuid,uuid,text,text,jsonb,uuid,uuid,uuid,text,text),
  public.hub_library_delete_folder(uuid,text,timestamptz,boolean,text),
  public.hub_library_group_category(uuid,text,text,text,uuid[]) to service_role;
notify pgrst,'reload schema';
commit;
