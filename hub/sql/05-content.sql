-- Run after the earlier migrations in the Cluster 6 Supabase SQL Editor.
begin;
alter table public.announcements add column publish_at timestamptz;

create table public.hub_content_trash (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('announcements','events','lessons','materials','photos')),
  record jsonb not null,
  deleted_at timestamptz not null default clock_timestamp()
);
alter table public.hub_content_trash enable row level security;
revoke all on public.hub_content_trash from public, anon, authenticated, service_role;
grant select, insert, delete on public.hub_content_trash to service_role;

create function public.hub_content_version() returns trigger
language plpgsql set search_path='' as $$
begin
  new.content_version := gen_random_uuid();
  return new;
end $$;

do $$
declare kind text;
begin
  foreach kind in array array['announcements','events','lessons','materials','photos'] loop
    execute format('alter table public.%I add column content_version uuid not null default gen_random_uuid()', kind);
    execute format('create trigger hub_content_version before update on public.%I for each row execute function public.hub_content_version()', kind);
  end loop;
end $$;

create or replace function public.hub_audit() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 verb text:=lower(tg_op);
 actor text:=coalesce(nullif(current_setting('hub.actor',true),''),
   nullif(current_setting('request.headers',true),'')::jsonb->>'x-hub-actor');
 reason text:=nullif(current_setting('hub.reason',true),'');
begin
 if tg_op='INSERT' and current_setting('hub.content_restore',true)='yes' then
   verb:='restore';
 end if;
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

-- Keep the content mutation, recoverable copy and audit entry in one transaction.
create function public.hub_content_change(
  p_kind text, p_action text, p_actor text, p_id uuid,
  p_version uuid, p_fields jsonb
) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  fields text[];
  columns text;
  assignments text;
  current_record jsonb;
  restored_record jsonb;
  undo_id uuid;
  affected integer;
begin
  fields := case p_kind
    when 'announcements' then array['title','body','date','is_important','is_published','publish_at']
    when 'events' then array['title','date','start_time','ends_at','location','description']
    when 'lessons' then array['title','lesson_date','leader_name','summary','link_url','storage_path']
    when 'materials' then array['title','description','category','type','url','storage_path','sort_order']
    when 'photos' then array['event_title','caption','alt_text','storage_path','taken_on','sort_order']
    end;
  if fields is null or p_action not in ('create','edit','delete','restore') then
    raise exception using message='Unknown content action.', errcode='P0001';
  end if;
  perform set_config('hub.actor', p_actor, true);
  if p_action='restore' then
    delete from public.hub_content_trash where id=p_id and kind=p_kind
      returning record into restored_record;
    if not found then
      raise exception using message='This item was already restored or is unavailable.', errcode='P0001';
    end if;
  elsif p_action in ('edit','delete') then
    execute format('select to_jsonb(t) from public.%I t where id=$1 and content_version=$2 for update',p_kind)
      into current_record using p_id,p_version;
    if current_record is null then
      raise exception using message='This item changed. Reload the section and try again.', errcode='P0001';
    end if;
  end if;

  if p_action='delete' then
    insert into public.hub_content_trash(kind, record)
      values(p_kind,current_record) returning id into undo_id;
    execute format('delete from public.%I where id=$1',p_kind) using p_id;
    return jsonb_build_object('undo',undo_id);
  end if;

  if p_action='edit' then
    select string_agg(format('%1$I=patch.%1$I', field), ', ') into assignments from unnest(fields) field;
    execute format('update public.%1$I t set %2$s from jsonb_populate_record(null::public.%1$I,$1) patch where t.id=$2',p_kind,assignments)
      using current_record || p_fields, p_id;
    return jsonb_build_object('id',p_id);
  end if;

  fields := fields || array['id','created_at'];
  select string_agg(quote_ident(field), ', ') into columns from unnest(fields) field;
  if p_action='restore' then
    perform set_config('hub.content_restore','yes',true);
    execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I,$1)',p_kind,columns)
      using restored_record;
    return jsonb_build_object('id',restored_record->>'id');
  end if;

  -- A retry after an interrupted response uses the same record ID.
  execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I,$1) on conflict(id) do nothing',p_kind,columns)
    using p_fields || jsonb_build_object('id',p_id,'created_at',clock_timestamp());
  get diagnostics affected = row_count;
  return jsonb_build_object('id',p_id,'created',affected=1);
end $$;
revoke all on function public.hub_content_version(), public.hub_content_change(text,text,text,uuid,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.hub_content_change(text,text,text,uuid,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
