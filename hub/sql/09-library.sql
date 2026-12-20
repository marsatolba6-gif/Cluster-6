-- Run in the same transaction as scripts/backup-library.psql.
-- Keep both legacy tables and all Storage objects intact.
do $$
begin
  if current_setting('hub.library_csv_exported',true) is distinct from 'yes' then
    raise exception 'Run scripts/backup-library.psql before this migration in the same psql transaction.';
  end if;
end $$;
lock table public.lessons, public.materials in share mode;

create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('lesson','material')),
  title text not null check (btrim(title) <> ''),
  description text not null default '' check (char_length(description) <= 140 and description !~ E'[\r\n]'),
  category text not null default '' ,
  item_date date not null default ((now() at time zone 'Asia/Manila')::date),
  speaker text,
  source_type text not null check (source_type in ('upload','drive','slides','onedrive','link')),
  source_url text,
  preview_url text,
  download_url text,
  storage_path text,
  preview_path text,
  thumb_path text,
  file_name text,
  file_size_bytes bigint check (file_size_bytes > 0),
  mime_type text,
  page_count integer check (page_count > 0),
  sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  is_published boolean not null default true,
  is_pinned boolean not null default false,
  uploaded_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  content_version uuid not null default gen_random_uuid(),
  deleted_at timestamptz,
  check (kind = 'lesson' or speaker is null),
  check (num_nonnulls(source_url, storage_path) = 1),
  check ((source_type = 'upload') = (storage_path is not null)),
  check (source_url is null or source_url ~ '^https://'),
  check (preview_url is null or preview_url ~ '^https://'),
  check (download_url is null or download_url ~ '^https://')
);
create index library_items_browse on public.library_items
  (kind, is_pinned desc, item_date desc, id) where deleted_at is null;

create table public.hub_library_uploads (
  id uuid primary key,
  item_id uuid not null,
  actor_email text not null,
  slot text not null check (slot in ('file','preview')),
  path text not null unique,
  file_name text not null,
  mime_type text not null,
  bytes bigint not null check (bytes between 1 and 26214400),
  expires_at timestamptz not null default now() + interval '2 hours',
  consumed_at timestamptz
);
alter table public.library_items enable row level security;
alter table public.hub_library_uploads enable row level security;
revoke all on public.library_items, public.hub_library_uploads from public, anon, authenticated, service_role;
grant select on public.library_items to service_role;
grant select,insert on public.hub_library_uploads to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('cluster6-library','cluster6-library',false,26214400,
  array['application/pdf','image/jpeg','image/png','image/webp','application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

with legacy as (
  select id, 'lesson' as kind, title, summary as description, '' as category,
    lesson_date as item_date, nullif(leader_name,'') as speaker, link_url as link,
    storage_path, created_at from public.lessons
  union all
  select id, 'material', title, description, category,
    (created_at at time zone 'Asia/Manila')::date, null, url, storage_path, created_at
  from public.materials
)
insert into public.library_items
  (id,kind,title,description,category,item_date,speaker,source_type,source_url,download_url,storage_path,file_name,created_at,updated_at)
select id,kind,title,left(btrim(regexp_replace(description,'[[:space:]]+',' ','g')),140),
  category,item_date,speaker,
  case
    when storage_path is not null then 'upload'
    when link ~* '^https://docs[.]google[.]com/presentation/' then 'slides'
    when link ~* '^https://drive[.]google[.]com([/?#]|$)' then 'drive'
    when link ~* '^https://(1drv[.]ms|onedrive[.]live[.]com|[a-z0-9-]+[.]sharepoint[.]com)([/?#]|$)' then 'onedrive'
    else 'link'
  end,
  link,link,storage_path,nullif(regexp_replace(storage_path,'^.*/',''),''),
  created_at,created_at
from legacy;

do $$
begin
  if (select count(*) from public.lessons) <>
     (select count(*) from public.library_items where kind='lesson') or
     (select count(*) from public.materials) <>
     (select count(*) from public.library_items where kind='material') then
    raise exception 'Library copy failed row-count verification';
  end if;
end $$;

insert into public.audit_log(action,table_name,record_id,summary)
select 'import','library_items',id,'Imported legacy '||kind from public.library_items;

create function public.hub_library_change(
  p_id uuid, p_version uuid, p_actor text, p_action text, p_fields jsonb,
  p_file uuid, p_preview uuid
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  old_row public.library_items;
  item public.library_items;
  ticket public.hub_library_uploads;
  stamp timestamptz := clock_timestamp();
begin
  if p_action not in ('save','pin','publish','delete','restore') or p_actor is null then
    raise exception 'Invalid Library action';
  end if;
  select * into old_row from public.library_items where id=p_id for update;
  if found then
    if old_row.content_version is distinct from p_version or
      (old_row.deleted_at is not null) <> (p_action = 'restore') then
      raise exception 'This item changed. Reload the Library and try again.';
    end if;
  elsif p_action <> 'save' or p_version is not null then
    raise exception 'This item is unavailable.';
  end if;

  if p_action = 'save' then
    item := jsonb_populate_record(null::public.library_items, p_fields);
    if p_file is not null then
      update public.hub_library_uploads set consumed_at=stamp
      where id=p_file and item_id=p_id and actor_email=p_actor and slot='file'
        and expires_at > stamp and consumed_at is null returning * into ticket;
      if not found then raise exception 'The file upload expired. Choose the file again.'; end if;
      item.storage_path := ticket.path;
      item.file_name := ticket.file_name;
      item.file_size_bytes := ticket.bytes;
      item.mime_type := ticket.mime_type;
    end if;
    if p_preview is not null then
      update public.hub_library_uploads set consumed_at=stamp
      where id=p_preview and item_id=p_id and actor_email=p_actor and slot='preview'
        and expires_at > stamp and consumed_at is null returning * into ticket;
      if not found then raise exception 'The preview upload expired. Choose the PDF again.'; end if;
      item.preview_path := ticket.path;
    end if;
    if old_row.id is null then
      insert into public.library_items
        (id,kind,title,description,category,item_date,speaker,source_type,source_url,preview_url,
          download_url,storage_path,preview_path,file_name,file_size_bytes,mime_type,is_published,is_pinned,uploaded_by)
      values (p_id,item.kind,item.title,item.description,item.category,item.item_date,item.speaker,
        item.source_type,item.source_url,item.preview_url,item.download_url,item.storage_path,
        item.preview_path,item.file_name,item.file_size_bytes,item.mime_type,item.is_published,item.is_pinned,
        case when p_file is not null then p_actor end)
      returning * into item;
    else
      update public.library_items set
        kind=item.kind,title=item.title,description=item.description,category=item.category,item_date=item.item_date,
        speaker=item.speaker,source_type=item.source_type,source_url=item.source_url,preview_url=item.preview_url,
        download_url=item.download_url,storage_path=item.storage_path,preview_path=item.preview_path,
        file_name=item.file_name,file_size_bytes=item.file_size_bytes,mime_type=item.mime_type,
        is_published=item.is_published,is_pinned=item.is_pinned,
        uploaded_by=case when p_file is not null then p_actor when item.storage_path is not null then old_row.uploaded_by end,
        thumb_path=case when item.preview_path is not distinct from old_row.preview_path and item.storage_path is not distinct from old_row.storage_path then old_row.thumb_path end,
        page_count=case when item.preview_path is not distinct from old_row.preview_path and item.storage_path is not distinct from old_row.storage_path then old_row.page_count end,
        sha256=case when item.storage_path is not distinct from old_row.storage_path then old_row.sha256 end,
        updated_at=stamp,content_version=gen_random_uuid()
      where id=p_id returning * into item;
    end if;
  else
    update public.library_items set
      is_pinned=case when p_action='pin' then not is_pinned else is_pinned end,
      is_published=case when p_action='publish' then not is_published else is_published end,
      deleted_at=case when p_action='delete' then stamp when p_action='restore' then null else deleted_at end,
      updated_at=stamp,content_version=gen_random_uuid()
    where id=p_id returning * into item;
  end if;
  insert into public.audit_log(actor_email,action,table_name,record_id,summary)
  values (p_actor,
    case when p_action='save' then case when old_row.id is null then 'insert' else 'update' end else p_action end,
    'library_items',p_id,p_action||' · '||item.kind);
  return jsonb_build_object('id',item.id,'version',item.content_version,'published',item.is_published,'pinned',item.is_pinned);
end $$;
revoke all on function public.hub_library_change(uuid,uuid,text,text,jsonb,uuid,uuid) from public,anon,authenticated;
grant execute on function public.hub_library_change(uuid,uuid,text,text,jsonb,uuid,uuid) to service_role;

select kind, count(*) as rows_copied from public.library_items group by kind order by kind;
