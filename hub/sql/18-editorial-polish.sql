begin;
set local lock_timeout = '5s';

create or replace function public.hub_photo_change(
  p_id uuid, p_ticket uuid, p_version uuid, p_actor text, p_action text, p_fields jsonb
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  old public.photos;
  item public.photos;
  ticket public.hub_photo_uploads;
begin
  if p_action not in ('create','edit','delete') or nullif(p_actor,'') is null then
    raise exception 'Invalid photo action.';
  end if;
  perform set_config('hub.actor',p_actor,true);

  -- Photo edits are short transactions. Serialize them so moving or choosing
  -- a cover cannot leave two covers for the same album.
  perform pg_advisory_xact_lock(hashtextextended('cluster6-photo-covers',0));
  select * into old from public.photos where id=p_id for update;
  if p_action = 'create' and found then
    if exists (select from public.hub_photo_uploads where id=p_ticket
        and photo_id=p_id and actor_email=p_actor and consumed_at is not null) then
      return jsonb_build_object('id',old.id);
    end if;
    raise exception 'This photo already exists. Refresh to check the upload.';
  elsif p_action <> 'create' and (old.id is null or old.content_version is distinct from p_version) then
    raise exception 'This photo changed. Refresh and try again.';
  end if;

  if p_action='delete' then
    insert into public.hub_photo_cleanup(id,objects)
      values (p_id, jsonb_build_array(old.storage_path,old.medium_path,old.thumbnail_path));
    delete from public.photos where id=p_id;
    return jsonb_build_object('id',p_id);
  end if;

  item := jsonb_populate_record(null::public.photos,p_fields);
  item.event_title := nullif(btrim(item.event_title),'');
  if item.event_id is not null then
    perform id from public.events where id=item.event_id for key share;
    if not found then raise exception 'The selected gathering is no longer available.'; end if;
  end if;
  if item.event_title is null or char_length(item.event_title)>180 or
      char_length(coalesce(item.caption,''))>300 or item.taken_on is null or
      item.sort_order is null or item.sort_order not between 0 and 99999 or item.is_cover is null then
    raise exception 'Enter a valid album, date, caption and sort order.';
  end if;

  if item.is_cover then
    update public.photos set is_cover=false where id<>p_id and is_cover
      and lower(btrim(event_title))=lower(item.event_title);
  end if;

  if p_action='create' then
    update public.hub_photo_uploads set consumed_at=now()
      where id=p_ticket and photo_id=p_id and actor_email=p_actor and consumed_at is null
      and expires_at>now() returning * into ticket;
    if not found then raise exception 'This upload expired. Retry the photo.'; end if;
    insert into public.photos(id,event_id,event_title,caption,taken_on,is_cover,sort_order,
      storage_path,medium_path,thumbnail_path)
    values(p_id,item.event_id,item.event_title,coalesce(item.caption,''),item.taken_on,item.is_cover,item.sort_order,
      ticket.variants->'original'->>'path',ticket.variants->'medium'->>'path',ticket.variants->'thumb'->>'path');
  else
    update public.photos set event_id=item.event_id,event_title=item.event_title,
      caption=coalesce(item.caption,''),taken_on=item.taken_on,is_cover=item.is_cover,sort_order=item.sort_order
      where id=p_id;
  end if;
  return jsonb_build_object('id',p_id);
end $$;
revoke all on function public.hub_photo_change(uuid,uuid,uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.hub_photo_change(uuid,uuid,uuid,text,text,jsonb) to service_role;

create function public.hub_rename_photo_album(p_actor text,p_from text,p_to text)
returns integer language plpgsql security definer set search_path = '' as $$
declare updated integer;
begin
  p_from := lower(btrim(p_from));
  p_to := btrim(p_to);
  if nullif(btrim(p_actor),'') is null or coalesce(char_length(p_from),0) not between 1 and 180
      or coalesce(char_length(p_to),0) not between 1 and 180 then
    raise exception 'Enter a valid album name.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cluster6-photo-covers',0));
  if lower(p_to) <> p_from and exists (select 1 from public.photos where lower(btrim(event_title))=lower(p_to)) then
    raise exception 'That album name is already in use.';
  end if;
  perform set_config('hub.actor',p_actor,true);
  perform set_config('hub.reason','Album renamed',true);
  update public.photos set event_title=p_to
    where lower(btrim(event_title))=p_from and event_title is distinct from p_to;
  get diagnostics updated = row_count;
  return updated;
end $$;

-- Confirm the roster versions as a single transaction and let the existing
-- roster trigger bump versions and audit each changed name.
create function public.hub_tidy_people_names(p_actor text,p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; updated integer;
begin
  if nullif(btrim(p_actor),'') is null or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Review the names before saving.';
  end if;
  n := jsonb_array_length(p_rows);
  if n not between 1 and 2000 then raise exception 'Review up to 2,000 names.'; end if;
  lock table public.people in share row exclusive mode;
  if n <> (select count(distinct id) from jsonb_to_recordset(p_rows) as rows(id uuid))
     or n <> (select count(*) from jsonb_to_recordset(p_rows) as rows(id uuid,version uuid,name text)
       join public.people p on p.id=rows.id and p.roster_version=rows.version
       where char_length(rows.name) between 1 and 160
         and public.roster_name(p.name)=public.roster_name(rows.name)) then
    raise exception 'The roster changed. Reload and review the names again.';
  end if;
  perform set_config('hub.actor',p_actor,true);
  perform set_config('hub.reason','Tidied name capitalization and spacing',true);
  update public.people p set name=rows.name
    from jsonb_to_recordset(p_rows) as rows(id uuid,name text)
    where p.id=rows.id and p.name is distinct from rows.name;
  get diagnostics updated = row_count;
  return updated;
end $$;

alter table public.series add column pdf_cover_source text,
  add column pdf_cover_path text check (pdf_cover_path ~ ('^series/' || id || '/[a-f0-9-]{36}[.]webp$'));

create function public.hub_save_pdf_series_cover(p_id uuid,p_source text,p_path text,p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare first_pdf text;
begin
  if nullif(btrim(p_actor),'') is null or p_source is null
     or p_path !~ ('^series/' || p_id || '/[a-f0-9-]{36}[.]webp$') then
    raise exception 'Invalid series cover.';
  end if;
  perform pg_advisory_xact_lock(614246,14);
  select coalesce(preview_path,storage_path) into first_pdf from public.library_items
    where series_id=p_id and is_published and deleted_at is null and source_type='upload'
      and (preview_path is not null or mime_type='application/pdf' or storage_path ~* '[.]pdf$')
    order by series_order,id limit 1;
  if first_pdf is distinct from p_source then raise exception 'The first PDF changed.'; end if;
  update public.series set pdf_cover_source=p_source,pdf_cover_path=p_path
    where id=p_id and pdf_cover_source is distinct from p_source;
  if not found then raise exception 'The series cover is already available.'; end if;
  insert into public.audit_log(actor_email,action,table_name,record_id,summary)
    values (p_actor,'update','series',p_id,'Generated cover from first PDF');
end $$;

revoke all on function public.hub_rename_photo_album(text,text,text),public.hub_tidy_people_names(text,jsonb),
  public.hub_save_pdf_series_cover(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.hub_rename_photo_album(text,text,text),public.hub_tidy_people_names(text,jsonb),
  public.hub_save_pdf_series_cover(uuid,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
