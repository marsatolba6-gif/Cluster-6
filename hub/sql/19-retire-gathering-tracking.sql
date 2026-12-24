-- Export public.events to CSV before applying. This migration replaces functions only.
-- Existing events, audit entries, snapshot rows and historical photo links are retained.
begin;
set local lock_timeout = '5s';

-- Album names are free text. Editing a photo leaves its historical event_id untouched.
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
    insert into public.photos(id,event_title,caption,taken_on,is_cover,sort_order,
      storage_path,medium_path,thumbnail_path)
    values(p_id,item.event_title,coalesce(item.caption,''),item.taken_on,item.is_cover,item.sort_order,
      ticket.variants->'original'->>'path',ticket.variants->'medium'->>'path',ticket.variants->'thumb'->>'path');
  else
    update public.photos set event_title=item.event_title,
      caption=coalesce(item.caption,''),taken_on=item.taken_on,is_cover=item.is_cover,sort_order=item.sort_order
      where id=p_id;
  end if;
  return jsonb_build_object('id',p_id);
end $$;

create or replace function public.hub_overview() returns jsonb
language sql stable security invoker set search_path='' as $$
with stats(kind,n,last_date) as (
 select 'people',count(*),max(created_at) from public.people
 union all select 'level_history',count(*),max(changed_at) from public.level_history
 union all select 'announcements',count(*),max(created_at) from public.announcements
 union all select 'lessons',count(*),max(created_at) from public.lessons
 union all select 'materials',count(*),max(created_at) from public.materials
 union all select 'photos',count(*),max(created_at) from public.photos
 union all select 'audit_log',count(*),max(created_at) from public.audit_log where table_name <> 'events'
), edits as (select table_name,max(created_at) at_time from public.audit_log group by table_name)
select jsonb_build_object('stats',(select jsonb_object_agg(kind,jsonb_build_object(
 'count',n,'last',greatest(last_date,at_time))) from stats left join edits on kind=table_name),
 'needs',jsonb_build_object(
 'people',(select count(*) from public.people where is_active and level is null),
 'lessons',(select count(*) from public.lessons where nullif(btrim(link_url),'') is null and nullif(btrim(storage_path),'') is null),
 'materials',(select count(*) from public.materials where nullif(btrim(category),'') is null),
 'announcements',(select count(*) from public.announcements where not is_published)))
$$;

create or replace function public.hub_quality() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'duplicate_names',(
      select count(*) from (
        select public.roster_name(name) from public.people
        group by 1 having count(*)>1
      ) duplicates
    ),
    'missing_lesson_leader',(select count(*) from public.lessons where btrim(leader_name)=''),
    'missing_material_category',(select count(*) from public.materials where btrim(category)=''),
    'missing_photo_caption',(select count(*) from public.photos where btrim(caption)=''),
    'future_photos',(select count(*) from public.photos where taken_on>(now() at time zone 'Asia/Manila')::date),
    'future_level_changes',(select count(*) from public.level_history where effective_date>(now() at time zone 'Asia/Manila')::date),
    'future_roster_creation',(select count(*) from public.people where created_at>now())
  )
$$;

create or replace function public.hub_activity(p_table text,p_person text,p_actor text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc,page.id desc),'[]')
  from (
    select a.id,a.actor_email,a.action,a.table_name,a.record_id,a.summary,a.created_at,p.name as person_name
    from public.audit_log a
    left join public.level_history h on a.table_name='level_history' and a.record_id=h.id
    left join public.people p on p.id=case when a.table_name='people' then a.record_id else h.person_id end
    where a.table_name <> 'events' and (p_table is null or a.table_name=p_table)
      and (p_person is null or p.id::text=p_person or strpos(lower(p.name),lower(p_person))>0)
      and (p_actor is null or strpos(lower(a.actor_email),lower(p_actor))>0)
    order by a.created_at desc,a.id desc
    limit 31 offset greatest(p_offset,0)
  ) page
$$;

create or replace function public.hub_capture_quarter(p_actor text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  captured public.quarter_snapshots;
  now_at timestamptz := clock_timestamp();
  today date := (now_at at time zone 'Asia/Manila')::date;
  quarter_start date := date_trunc('quarter',today::timestamp)::date;
  year_start date := date_trunc('year',today::timestamp)::date;
  tally jsonb;
  new_people jsonb;
  moves jsonb;
  active integer;
begin
  with matrix as (
    select r.role, l.level, count(p.id)::integer n
    from (values ('Leader'),('Disciple')) r(role)
    cross join (values ('Emerging'),('Developing'),('Equipping'),('Empowering'),
      ('Multiplying'),('Unassigned')) l(level)
    left join public.people p on p.is_active and p.role=r.role
      and coalesce(p.level::text,'Unassigned')=l.level
    group by r.role,l.level
  ), subtotals as (
    select role,jsonb_object_agg(level,n) levels,sum(n) total from matrix group by role
  )
  select jsonb_object_agg(role,levels),coalesce(sum(total),0)::integer
  into tally,active from subtotals;

  select jsonb_build_object('quarter',count(*) filter (where joined >= quarter_start),
    'year',count(*)) into new_people
  from (
    select coalesce(p.on_roster_since,(p.created_at at time zone 'Asia/Manila')::date) joined
    from public.people p
    where not exists (select 1 from public.roster_baseline b where p.id=any(b.person_ids))
  ) p where joined between year_start and today;

  select jsonb_build_object('quarter',count(*) filter (where effective_date >= quarter_start),
    'year',count(*)) into moves
  from public.level_history
  where effective_date between year_start and today and changed_at <= now_at
    and from_level <> to_level;

  tally := tally || jsonb_build_object(
    'quarterActivity',jsonb_build_object('newPeople',new_people->'quarter','levelMoves',moves->'quarter'),
    'yearActivity',jsonb_build_object('newPeople',new_people->'year','levelMoves',moves->'year'));

  insert into public.quarter_snapshots(year,quarter,captured_by,captured_at,active_total,counts)
  values(extract(year from now_at at time zone 'Asia/Manila'),
    extract(quarter from now_at at time zone 'Asia/Manila'),p_actor,now_at,active,tally)
  returning * into captured;

  insert into public.audit_log(actor_email,action,table_name,record_id,summary)
  values(p_actor,'snapshot','quarter_snapshots',captured.id,
    'Captured '||captured.year||' Q'||captured.quarter||' · '||active||' active');
  return to_jsonb(captured);
end $$;

notify pgrst,'reload schema';
commit;
