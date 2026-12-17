-- Add explicit reports to existing gatherings. Historical dates alone don't verify attendance.
-- Run after 05-content.sql. Existing event rows remain scheduled until reviewed.
begin;
alter table public.events
  add column gathering_status text not null default 'scheduled'
    check (gathering_status in ('scheduled','held','skipped','cancelled','disrupted')),
  add column gathering_kind text not null default 'event'
    check (gathering_kind in ('event','special')),
  add column attendance integer check (attendance between 0 and 100000),
  add column status_reason text check (char_length(status_reason)<=500),
  add constraint gathering_reason_required check (
    gathering_status not in ('skipped','cancelled','disrupted') or nullif(btrim(status_reason),'') is not null),
  add constraint gathering_attendance_reported check (attendance is null or gathering_status='held');

create or replace function public.hub_content_change(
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
    when 'events' then array['title','date','start_time','ends_at','location','description','gathering_status','gathering_kind','attendance','status_reason']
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

  -- Undo may restore a pre-migration event whose saved JSON lacks these keys.
  if p_kind='events' then
    if p_action='restore' then
      restored_record := jsonb_build_object('gathering_status','scheduled','gathering_kind','event') || restored_record;
    elsif p_action='create' then
      p_fields := jsonb_build_object('gathering_status','scheduled','gathering_kind','event') || p_fields;
    end if;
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
revoke all on function public.hub_content_change(text,text,text,uuid,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.hub_content_change(text,text,text,uuid,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
