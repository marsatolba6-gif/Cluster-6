-- Run in a transaction after exporting the Photos CSV and backing up any existing photo files.
do $$
begin
  if current_setting('hub.photos_backup_complete',true) is distinct from 'yes' then
    raise exception 'Back up the existing photo records and files before migrating.';
  end if;
end $$;

lock table public.photos in share mode;
alter table public.photos
  add column event_id uuid references public.events(id) on delete set null,
  add column medium_path text unique,
  add column thumbnail_path text unique,
  add column is_cover boolean not null default false;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('cluster6-photos','cluster6-photos',false,10485760,
  array['image/webp','image/jpeg']);

create table public.hub_photo_uploads (
  id uuid primary key,
  photo_id uuid not null,
  actor_email text not null,
  variants jsonb not null,
  expires_at timestamptz not null default now() + interval '2 hours',
  consumed_at timestamptz
);
create table public.hub_photo_cleanup (
  id uuid primary key,
  objects jsonb not null,
  queued_at timestamptz not null default now()
);
alter table public.hub_photo_uploads enable row level security;
alter table public.hub_photo_cleanup enable row level security;
revoke all on public.hub_photo_uploads, public.hub_photo_cleanup from public,anon,authenticated,service_role;
grant select,insert on public.hub_photo_uploads to service_role;
grant select,delete on public.hub_photo_cleanup to service_role;

create function public.hub_photo_change(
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
    select title into item.event_title from public.events where id=item.event_id for key share;
  end if;
  if item.event_title is null or char_length(item.event_title)>180 or
      char_length(coalesce(item.caption,''))>300 or item.taken_on is null or
      item.sort_order is null or item.sort_order not between 0 and 99999 or item.is_cover is null then
    raise exception 'Enter a valid album, date, caption and sort order.';
  end if;

  if item.is_cover then
    update public.photos set is_cover=false where id<>p_id and is_cover
      and ((item.event_id is not null and event_id=item.event_id) or
        (item.event_id is null and event_id is null and taken_on=item.taken_on
          and lower(btrim(event_title))=lower(item.event_title)));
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
