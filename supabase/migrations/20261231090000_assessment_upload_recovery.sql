-- Apply after 031 and before deploying the matching assessment-media function.
-- Retain legacy upload operations while the old function drains. Only drive_id
-- is visible to grading/playback. Pending uploads use one pre-generated Drive
-- ID throughout retries, including a response lost after Drive accepted bytes.
alter table jv_exam.media
  add column if not exists pending_id text,
  add column if not exists pending_bytes integer;

create or replace function public.assessment_media(p_op text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare allowed boolean; info jsonb; d jsonb:=p_data; a jv_exam.attempt; p jv_exam.paper; m jv_exam.media; s text:=d->>'slot'; i int; u uuid:=(d->>'user')::uuid;
begin
 if p_op='allowed' then
  return to_jsonb(exists(select from jv_exam.paper b where b.published and
   ((now() between b.opens and b.closes and jv_exam.eligible(b,u) is not null)
    or exists(select from jv_exam.attempt t where t.paper=b.id and t.student=u and t.submitted is null and t.deadline>now()))));
 end if;
 if p_op='ready' then update jv_exam.runtime set ready=now() where id=true; return 'true'; end if;
 if p_op='expired' then
  if not exists(select from jv_exam.runtime where cron_key::text=d->>'token') then raise exception 'Invalid request'; end if;
  delete from jv_exam.media where expires<=now() and drive_id is null and pending_id is null;
  return coalesce((select jsonb_agg(t) from (select coalesce(drive_id,pending_id) as drive_id from jv_exam.media where expires<=now() order by expires limit 50)t),'[]');
 elsif p_op='deleted' then delete from jv_exam.media where expires<=now() and coalesce(drive_id,pending_id)=d->>'file'; return 'true';
 end if;
 select * into a from jv_exam.attempt where id=(d->>'attempt')::uuid;
 if a.id is null then raise exception 'Invalid attempt'; end if;
 select * into p from jv_exam.paper where id=a.paper;
 -- A second check inside Postgres protects recovery even if an admin's
 -- role changes while the Edge Function is checking Drive metadata.
 if p_op in ('pending_v2','recover_v2') then
  if not exists(select from public.admin_users where user_id=u and role='admin')
   then raise exception 'Admins only'; end if;
  if p_op='pending_v2' then
   return coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'file',pending_id,'bytes',pending_bytes,'mime',mime))
    from jv_exam.media where attempt=a.id and expires>now() and pending_id is not null),'[]');
  end if;
  update jv_exam.media set drive_id=pending_id,pending_id=null,pending_bytes=null
   where attempt=a.id and slot=s and drive_id is null and pending_id=d->>'file' and expires>now();
  if found then
   insert into jv_exam.audit values(u,'recover:'||s,a.id,now());
   return 'true';
  end if;
  return to_jsonb(exists(select from jv_exam.media where attempt=a.id and slot=s and drive_id=d->>'file' and expires>now()));
 end if;
 if p_op='view' then
  select * into m from jv_exam.media where attempt=a.id and slot=s and expires>now();
  if m.drive_id is null then raise exception 'File unavailable'; end if;
  insert into jv_exam.audit values(u,'media:'||s,a.id,now());
  return jsonb_build_object('file',m.drive_id,'mime',m.mime);
 end if;
 if u is distinct from a.student or a.device is distinct from (d->>'device')::uuid then raise exception 'Invalid session'; end if;
 -- Legacy requests cannot release or complete an upload owned by v2.
 if p_op='abort' then
  delete from jv_exam.media where attempt=a.id and slot=s and drive_id is null and pending_bytes is null;
  return 'true';
 end if;
 if p_op='complete' then
  update jv_exam.media set drive_id=d->>'file' where attempt=a.id and slot=s and drive_id is null and pending_bytes is null and expires>now();
  return to_jsonb(found);
 end if;
 if p_op in ('bind_v2','complete_v2') then
  if coalesce(d->>'file','') !~ '^[A-Za-z0-9_-]{1,255}$' then raise exception 'Invalid file'; end if;
  -- Compare and set under a short row lock. No Drive request holds a lock.
  select * into m from jv_exam.media where attempt=a.id and slot=s and expires>now() for update;
  if not found then raise exception 'Missing upload'; end if;
  if p_op='complete_v2' then
   if m.drive_id is not null then return to_jsonb(m.drive_id=d->>'file'); end if;
   if m.pending_id is distinct from (d->>'file') then return 'false'; end if;
   update jv_exam.media set drive_id=m.pending_id,pending_id=null,pending_bytes=null
    where attempt=a.id and slot=s;
   return 'true';
  end if;
  if m.drive_id is not null then return '{"done":true}'; end if;
  if m.pending_bytes is null or m.pending_bytes is distinct from (d->>'bytes')::int
    or m.mime is distinct from (d->>'mime') then raise exception 'Invalid upload'; end if;
  -- A concurrent request may have bound a different ID. Only the winner
  -- can create a new Drive file. Other requests must check its status.
  if m.pending_id is not null then return jsonb_build_object('existing',m.pending_id); end if;
  update jv_exam.media set pending_id=d->>'file' where attempt=a.id and slot=s;
  return jsonb_build_object('bound',d->>'file');
 end if;
 if p_op not in ('reserve','reserve_v2') or s is null or s!~'^(photo|extra|audio|video)-[0-9]{1,2}$' or s~'-0[0-9]' then raise exception 'Invalid upload'; end if;
 i:=split_part(s,'-',2)::int;
 allowed:=now()<=a.deadline+interval '1 minute' and (a.submitted is null or a.submitted>=now()-interval '1 minute') and coalesce(
  (s like 'photo-%' and i<(p.settings->>'photos')::int) or
  (s like 'extra-%' and i<(p.settings->>'extra')::int) or
  (s='audio-0' and (p.settings->>'audio')::int>0) or
  (s like 'video-%' and p.kind='interview' and a.sequence->>i=a.current_q and now()>=a.switched+interval '3 seconds' and now()<=a.switched+interval '110 seconds'),false);
 info:=jsonb_build_object('folder',p.title||'_'||p.id,'student',coalesce((select full_name from public.profiles where user_id=u limit 1),'Student')||'_'||a.id,
  'group',case when p.round_id is null then 'Internships' else 'Competitions' end);
 if p_op='reserve_v2' then
  if coalesce((d->>'bytes')::int,0) not between 1 and 8000000 or d->>'mime' is null then raise exception 'Invalid media'; end if;
  -- This branch may verify an existing upload after the question ends.
  -- Only a valid current slot can initiate a new upload.
  if allowed then
   insert into jv_exam.media(attempt,slot,mime,expires,pending_bytes)
    values(a.id,s,d->>'mime',now()+interval '15 days',(d->>'bytes')::int)
    on conflict(attempt,slot) do update set mime=excluded.mime,pending_bytes=excluded.pending_bytes,created=now()
     where jv_exam.media.drive_id is null and jv_exam.media.pending_id is null
       and jv_exam.media.created<now()-interval '60 seconds' and jv_exam.media.expires>now();
  end if;
  select * into m from jv_exam.media where attempt=a.id and slot=s and expires>now();
  if not found then raise exception 'Invalid slot'; end if;
  if m.drive_id is not null then return '{"done":true}'; end if;
  if m.pending_bytes is null then raise exception 'Upload in progress'; end if;
  allowed:=allowed and m.mime=d->>'mime' and m.pending_bytes=(d->>'bytes')::int;
  if not allowed and m.pending_id is null then raise exception 'Invalid slot'; end if;
  return info||jsonb_build_object('pending',m.pending_id,'bytes',m.pending_bytes,'mime',m.mime,'can_upload',allowed);
 end if;
 if not allowed then raise exception 'Invalid slot'; end if;
 insert into jv_exam.media(attempt,slot,mime,expires) values(a.id,s,d->>'mime',now()+interval '15 days')
  on conflict(attempt,slot) do update set mime=excluded.mime,created=now() where jv_exam.media.drive_id is null and jv_exam.media.pending_bytes is null and jv_exam.media.created<now()-interval '60 seconds';
 if not found then
  if exists(select from jv_exam.media where attempt=a.id and slot=s and drive_id is not null) then return '{"done":true}'; end if;
  raise exception 'Upload in progress';
 end if;
 return info;
end $$;
revoke all on function public.assessment_media(text,jsonb) from public,anon,authenticated;
grant execute on function public.assessment_media(text,jsonb) to service_role;
notify pgrst, 'reload schema';
