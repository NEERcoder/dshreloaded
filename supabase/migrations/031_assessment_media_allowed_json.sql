-- Return the allowed predicate as valid jsonb for PostgREST callers.
-- Keep the runtime health update scoped to its singleton row. Hosted SQL
-- guards reject unbounded UPDATE statements even when the table currently
-- contains only one row.
create or replace function public.assessment_media(p_op text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d jsonb:=p_data; a jv_exam.attempt; p jv_exam.paper; m jv_exam.media; s text:=d->>'slot'; i int; u uuid:=(d->>'user')::uuid;
begin
 if p_op='allowed' then
  return to_jsonb(exists(select from jv_exam.paper b where b.published and
   ((now() between b.opens and b.closes and jv_exam.eligible(b,u) is not null)
    or exists(select from jv_exam.attempt t where t.paper=b.id and t.student=u and t.submitted is null and t.deadline>now()))));
 end if;
 if p_op='ready' then update jv_exam.runtime set ready=now() where id=true; return 'true'; end if;
 if p_op='expired' then
  if not exists(select from jv_exam.runtime where cron_key::text=d->>'token') then raise exception 'Invalid request'; end if;
  delete from jv_exam.media where expires<=now() and drive_id is null;
  return coalesce((select jsonb_agg(t) from (select drive_id from jv_exam.media where expires<=now() limit 50)t),'[]');
 elsif p_op='deleted' then delete from jv_exam.media where expires<=now() and drive_id=d->>'file'; return 'true';
 end if;
 select * into a from jv_exam.attempt where id=(d->>'attempt')::uuid;
 if a.id is null then raise exception 'Invalid attempt'; end if;
 select * into p from jv_exam.paper where id=a.paper;
 if p_op='view' then
  select * into m from jv_exam.media where attempt=a.id and slot=s and expires>now();
  if m.drive_id is null then raise exception 'File unavailable'; end if;
  insert into jv_exam.audit values(u,'media:'||s,a.id,now());
  return jsonb_build_object('file',m.drive_id,'mime',m.mime);
 end if;
 if u is distinct from a.student or a.device is distinct from (d->>'device')::uuid then raise exception 'Invalid session'; end if;
 if p_op='abort' then
  delete from jv_exam.media where attempt=a.id and slot=s and drive_id is null;
  return 'true';
 end if;
 if p_op='complete' then
  update jv_exam.media set drive_id=d->>'file' where attempt=a.id and slot=s and drive_id is null and expires>now();
  return to_jsonb(found);
 end if;
 if p_op<>'reserve' or now()>a.deadline+interval '1 minute' or a.submitted<now()-interval '1 minute' or s!~'^(photo|extra|audio|video)-[0-9]{1,2}$' then raise exception 'Invalid upload'; end if;
 i:=split_part(s,'-',2)::int;
 if not coalesce((s like 'photo-%' and i<(p.settings->>'photos')::int) or
  (s like 'extra-%' and i<(p.settings->>'extra')::int) or
  (s='audio-0' and (p.settings->>'audio')::int>0) or
  (s like 'video-%' and p.kind='interview' and a.sequence->>i=a.current_q and now()>=a.switched+interval '3 seconds' and now()<=a.switched+interval '110 seconds'),false) or s~'-0[0-9]' then raise exception 'Invalid slot'; end if;
 insert into jv_exam.media(attempt,slot,mime,expires) values(a.id,s,d->>'mime',now()+interval '15 days')
  on conflict(attempt,slot) do update set mime=excluded.mime,created=now() where jv_exam.media.drive_id is null and jv_exam.media.created<now()-interval '60 seconds';
 if not found then
  if exists(select from jv_exam.media where attempt=a.id and slot=s and drive_id is not null) then return '{"done":true}'; end if;
  raise exception 'Upload in progress';
 end if;
 return jsonb_build_object('folder',p.title||'_'||p.id,'student',coalesce((select full_name from public.profiles where user_id=u limit 1),'Student')||'_'||a.id,
  'group',case when p.round_id is null then 'Internships' else 'Competitions' end);
end $$;
revoke all on function public.assessment_media(text,jsonb) from public,anon,authenticated;
grant execute on function public.assessment_media(text,jsonb) to service_role;
