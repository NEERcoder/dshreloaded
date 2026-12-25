-- Private immutable published papers, including marking keys. Authenticated clients
-- only call the explicit, scoped functions below. Never expose this schema in PostgREST.
create schema jv_exam;
revoke all on schema jv_exam from public, anon, authenticated;
create table jv_exam.paper (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null,
 opportunity uuid not null references public.opportunities(id) on delete restrict,
 round_id text, title text not null, kind text not null check(kind in ('quiz','interview')),
 opens timestamptz not null, closes timestamptz not null, duration int not null check(duration between 60 and 14400),
 settings jsonb not null, questions jsonb not null,
 published boolean not null default false, released boolean not null default false,
 updated timestamptz not null default now(), check(opens<closes)
);
create index on jv_exam.paper(opportunity);
create table jv_exam.attempt (
 id uuid primary key default gen_random_uuid(), paper uuid not null references jv_exam.paper,
 student uuid not null, registration uuid, application uuid, device uuid not null,
 started timestamptz not null, deadline timestamptz not null, consent text not null,
 submitted timestamptz, reason text, sequence jsonb not null, current_q text not null,
 switched timestamptz not null, spent jsonb not null default '{}', answers jsonb not null default '{}',
 rev int not null default 0, flags jsonb not null default '[]',
 strikes int not null default 0, events jsonb not null default '[]', last_strike timestamptz,
 marks jsonb not null default '{}', score numeric, decision text, notes text, appeal text, resolution text,
 unique(paper,student),unique(paper,registration)
);
create index on jv_exam.attempt(student);
create index on jv_exam.attempt(deadline) where submitted is null;
create table jv_exam.media(
 attempt uuid references jv_exam.attempt, slot text, drive_id text, mime text, created timestamptz default now(),
 expires timestamptz not null, primary key(attempt,slot)
);
create index on jv_exam.media(expires);
create table jv_exam.audit (
 actor uuid, action text not null, subject uuid, logged timestamptz default now()
);
create table jv_exam.runtime (id boolean primary key default true check(id), cron_key uuid default gen_random_uuid(), ready timestamptz);
insert into jv_exam.runtime default values;

create function jv_exam.eligible(p jv_exam.paper, candidate_id uuid) returns uuid language plpgsql stable set search_path='' as $$
declare k uuid;
begin
 if not exists(select from public.opportunities where id=p.opportunity and status='published') then return null; end if;
 if p.round_id is not null then
  select r.id into k from public.competition_registrations r
   left join public.competition_teams t on t.id=r.team_id
   left join public.competition_round_entries e on e.registration_id=r.id and e.round_id=p.round_id
   where r.competition_id=p.opportunity and r.status='registered'
   and ((r.team_id is null and r.participant_user_id=candidate_id) or (r.team_id is not null and t.captain_user_id=candidate_id))
   and coalesce(e.status,'registered') not in ('not_selected','completed')
   and (not coalesce((p.settings->>'invite')::boolean,false) or e.status in ('registered','qualified')) limit 1;
 else
  select a.id into k from public.internship_applications a where a.internship_id=p.opportunity
    and a.student_id=candidate_id and a.status not in ('withdrawn','rejected')
    and (not coalesce((p.settings->>'invite')::boolean,false) or a.status='shortlisted') limit 1;
 end if;
 return k;
end $$;

create function jv_exam.score(p jv_exam.paper,a jv_exam.attempt) returns numeric language plpgsql immutable set search_path='' as $$
declare q jsonb; v text; total numeric:=0; m numeric;
begin
 for q in select value from jsonb_array_elements(p.questions) loop
  v:=trim(coalesce(a.answers->>(q->>'id'),''));
  if q->>'type' in ('short','essay','video') then
   m:=(a.marks->>(q->>'id'))::numeric;
   if m is null then return null; end if;
   if m<0 or m>(q->>'points')::numeric then raise exception 'Marks outside permitted range'; end if;
   total:=total+m;
  elsif v<>'' then
   if lower(v)=lower(trim(q->>'key')) then total:=total+(q->>'points')::numeric;
   else total:=total-coalesce((q->>'penalty')::numeric,0); end if;
  end if;
 end loop;
 return total;
end $$;

create function jv_exam.finish(p jv_exam.paper,a jv_exam.attempt,why text) returns void language plpgsql set search_path='' as $$
begin
 update jv_exam.attempt set submitted=least(clock_timestamp(),deadline),reason=why, score=jv_exam.score(p,a)
 where id=a.id and submitted is null;
end $$;

create function jv_exam.release(p jv_exam.paper) returns boolean language plpgsql set search_path='' as $$
begin
 if p.released then return true; end if;
 if p.closes>=clock_timestamp() or exists(select from jv_exam.attempt where paper=p.id and
   (submitted is null or score is null or (decision is null and (strikes>=2 or jsonb_array_length(events)>0)))) then return false; end if;
 with ranked as (
   select id,row_number() over(order by score desc,submitted-started,id) as pos
   from jv_exam.attempt where paper=p.id and (decision is null or decision='reviewed')
 )
 update jv_exam.attempt a set decision=case when p.settings->>'rule'='top' and r.pos<=(p.settings->>'cutoff')::int then 'qualified'
  when p.settings->>'rule'='score' and a.score>=(p.settings->>'cutoff')::numeric then 'qualified'
  when p.settings->>'rule'='percent' and a.score*100>=(p.settings->>'cutoff')::numeric*
    (select sum((value->>'points')::numeric) from jsonb_array_elements(p.questions)) then 'qualified'
  when p.settings->>'rule'='manual' then 'reviewed' else 'not_selected' end
 from ranked r where a.id=r.id;
 if p.round_id is not null then
  insert into public.competition_round_entries(registration_id,round_id,status)
  select a.registration,p.round_id,a.decision from jv_exam.attempt a
   join public.competition_registrations r on r.id=a.registration and r.status='registered'
   where a.paper=p.id and a.decision in ('qualified','not_selected')
   on conflict(registration_id,round_id) do update set status=excluded.status;
 end if;
 update jv_exam.paper set released=true,updated=clock_timestamp() where id=p.id;
 return true;
end $$;

create function jv_exam.maintenance() returns void language plpgsql set search_path='' as $$
declare a jv_exam.attempt; p jv_exam.paper;
begin
 for a in select * from jv_exam.attempt where submitted is null and deadline<=now() for update skip locked loop
   select * into p from jv_exam.paper where id=a.paper;
   perform jv_exam.finish(p,a,'time');
 end loop;
 for p in select * from jv_exam.paper where published and not released and closes<now()
  and settings->>'auto'='true' for update skip locked loop
  perform jv_exam.release(p);
 end loop;
end $$;

create function public.assessment_admin(p_op text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); d jsonb:=p_data; pid uuid:=(d->>'id')::uuid; p jv_exam.paper; a jv_exam.attempt; q jsonb; n int; k text; v text;
begin
 if u is null or public.is_admin() is not true then raise exception 'Admin access required'; end if;
 if p_op='list' then
  return jsonb_build_object('papers',coalesce((select jsonb_agg(to_jsonb(t) order by updated desc) from
    (select x.id,x.title,x.kind,x.opens,x.closes,x.published,x.released,x.updated,x.opportunity,x.round_id,
      jsonb_array_length(x.questions) as count,(select count(*) from jv_exam.attempt where paper=x.id) as attempts,
      (select count(*) from jv_exam.attempt where paper=x.id and submitted is null and deadline>now()) as active
     from jv_exam.paper x) t),'[]'),
   'targets',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'category',category,'rounds',rounds) order by title)
   from public.opportunities where category in ('internship','competition') and status='published'),'[]'));
 end if;
 select * into p from jv_exam.paper where id=pid for update;
 if p.id is null and (p_op<>'save' or pid is not null) then raise exception 'Assessment not found'; end if;
 if p_op='save' then
  if p.published then raise exception 'Published assessments are locked. Duplicate to revise.'; end if;
  if length(trim(d->>'title')) not between 1 and 140 or octet_length(d::text)>4000000 then raise exception 'Check title or reduce image sizes'; end if;
  select category into k from public.opportunities where id=(d->>'opportunity')::uuid and status='published';
  if k is null or k not in ('internship','competition') then raise exception 'Choose an opportunity'; end if;
  if k='competition' and (d->>'kind'='interview' or not exists(select from public.opportunities o cross join lateral jsonb_array_elements(o.rounds) x
      where o.id=(d->>'opportunity')::uuid and x->>'id'=d->>'round_id')) then raise exception 'Choose a competition round'; end if;
  if k='internship' then d:=d-'round_id'; end if;
  if jsonb_typeof(d->'questions') is distinct from 'array' or jsonb_typeof(d->'settings') is distinct from 'object' then raise exception 'Invalid paper'; end if;
  n:=jsonb_array_length(d->'questions');
  if n>(case when d->>'kind'='interview' then 5 else 100 end) then raise exception 'Too many questions'; end if;
  if d->>'published'='true' then
   if k='competition' and exists(select from jv_exam.paper b where b.opportunity=(d->>'opportunity')::uuid
    and b.round_id=d->>'round_id' and b.published and not b.released) then raise exception 'This round already has a published assessment.'; end if;
   if (d#>>'{settings,rule}'='top' and (d#>>'{settings,cutoff}')::int<1) or (d#>>'{settings,rule}'='percent' and (d#>>'{settings,cutoff}')::numeric>100) then raise exception 'Check qualification threshold'; end if;
   if n=0 or (select count(distinct value->>'id') from jsonb_array_elements(d->'questions'))<>n or (d->>'closes')::timestamptz<=now() then raise exception 'Add questions and a future last start time'; end if;
   if not coalesce((d#>>'{settings,photos}')::int between 0 and 10 and (d#>>'{settings,audio}')::int between 0 and 20
       and (d#>>'{settings,extra}')::int between 0 and 3 and (d#>>'{settings,cutoff}')::numeric>=0
       and d#>>'{settings,rule}' in ('manual','score','percent','top'),false) then raise exception 'Check monitoring and result settings'; end if;
   for q in select value from jsonb_array_elements(d->'questions') loop
    v:=q->>'type';
    if not coalesce(length(trim(q->>'text'))>0 and (q->>'id')~'^[a-f0-9-]{36}$' and
      (q->>'points')::numeric between 0.01 and 10000 and (q->>'penalty')::numeric between 0 and 10000
      and (q->>'seconds')::int between 0 and 14400 and v in ('single','multi','boolean','blank','short','essay','video')
      and ((v='video')=(d->>'kind'='interview')),false) then raise exception 'Check question text, type, points and time'; end if;
    if v in ('single','multi','boolean','blank') and coalesce(trim(q->>'key'),'')='' then raise exception 'Missing answer key'; end if;
    if v in ('single','multi','boolean') and (jsonb_array_length(q->'options') not between 2 and 10 or exists(
      select from jsonb_array_elements_text(q->'options') x where trim(x)='') or exists(
      select from unnest(string_to_array(q->>'key',',')) b where b!~'^[0-9]$' or b::int>=jsonb_array_length(q->'options'))) then raise exception 'Invalid options or key'; end if;
   end loop;
   if (d->>'kind'='interview' or (d#>>'{settings,photos}')::int+(d#>>'{settings,audio}')::int+(d#>>'{settings,extra}')::int>0)
   and not exists(select from jv_exam.runtime where ready>now()-interval '10 minutes') then raise exception 'Check Google Drive in Assessments before publishing'; end if;
  end if;
  insert into jv_exam.paper(id,owner_id,opportunity,round_id,title,kind,opens,closes,duration,settings,questions,published)
   values(coalesce(pid,gen_random_uuid()),u,(d->>'opportunity')::uuid,d->>'round_id',d->>'title',d->>'kind',(d->>'opens')::timestamptz,
     (d->>'closes')::timestamptz,(d->>'duration')::int,d->'settings',d->'questions',(d->>'published')::boolean)
   on conflict(id) do update set opportunity=excluded.opportunity,round_id=excluded.round_id,title=excluded.title,kind=excluded.kind,
     opens=excluded.opens,closes=excluded.closes,duration=excluded.duration,settings=excluded.settings,questions=excluded.questions,
     published=excluded.published,updated=now() where not jv_exam.paper.published returning id into pid;
  insert into jv_exam.audit values(u,'save',pid,now());
  return jsonb_build_object('id',pid);
 elsif p_op='get' then return to_jsonb(p);
 elsif p_op='release' then
  if not p.published or not jv_exam.release(p) then raise exception 'Wait for the start window to close, then finish marking and reviewing flagged attempts.'; end if;
  insert into jv_exam.audit values(u,'release',pid,now());
  return 'true';
 elsif p_op='roster' then
  return coalesce((select jsonb_agg(to_jsonb(t)) from (select x.id,x.started,x.submitted,x.deadline,x.strikes,x.score,x.decision,x.reason,
   jsonb_array_length(x.events) as incidents, x.appeal is not null and x.resolution is null as appealed,coalesce(f.full_name,x.student::text) as name
   from jv_exam.attempt x left join public.profiles f on f.user_id=x.student where x.paper=pid
    and (coalesce(d->>'search','')='' or f.full_name ilike '%'||(d->>'search')||'%' or x.id::text=d->>'search')
    order by appealed desc,x.started desc limit 50 offset greatest(0,coalesce((d->>'offset')::int,0))) t),'[]');
 end if;
 select * into a from jv_exam.attempt where id=(d->>'attempt')::uuid and paper=pid for update;
 if a.id is null then raise exception 'Attempt not found'; end if;
 if p_op='review' then
  insert into jv_exam.audit values(u,'review',a.id,now());
  return (to_jsonb(a)-'device')||jsonb_build_object('media',coalesce((select jsonb_agg(slot order by slot) from jv_exam.media
   where attempt=a.id and drive_id is not null and expires>now()),'[]'));
 elsif p_op='grade' and a.submitted is not null then
  if coalesce(d->>'decision','') not in ('qualified','not_selected','reviewed') then raise exception 'Choose a decision'; end if;
  if p.released and a.appeal is null then raise exception 'Results already published'; end if;
  a.marks:=d->'marks'; a.score:=jv_exam.score(p,a);
  if a.score is null then raise exception 'Enter marks for each written or recorded answer'; end if;
  update jv_exam.attempt set marks=a.marks,score=a.score,decision=d->>'decision',notes=d->>'notes',resolution=nullif(trim(d->>'resolution'),'') where id=a.id;
  if p.released and p.round_id is not null and d->>'decision' in ('qualified','not_selected') then
   insert into public.competition_round_entries values(a.registration,p.round_id,d->>'decision') on conflict(registration_id,round_id) do update set status=excluded.status;
  end if;
  insert into jv_exam.audit values(u,'grade',a.id,now());
  return 'true';
 end if;
 raise exception 'Invalid admin request';
end $$;
revoke all on function public.assessment_admin(text,jsonb) from public,anon;
grant execute on function public.assessment_admin(text,jsonb) to authenticated;

create function public.assessment_student(p_op text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); d jsonb:=p_data; pid uuid:=(d->>'id')::uuid; p jv_exam.paper; a jv_exam.attempt;
 t timestamptz; ref uuid; seq jsonb; result jsonb; q jsonb; target text; allowance int; used numeric; event text; status text;
begin
 if u is null then raise exception 'Sign in to take an assessment'; end if;
 if p_op='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'kind',x.kind,'opens',x.opens,'closes',x.closes,'duration',x.duration,
    'opportunity',x.opportunity,'round_id',x.round_id,'owner',o.title,'count',jsonb_array_length(x.questions),'started',b.started,
    'submitted',coalesce(b.submitted,case when b.deadline<now() then b.deadline end),'released',x.released,'deadline',b.deadline,
    'eligible',jv_exam.eligible(x,u) is not null) order by x.opens desc)
    from jv_exam.paper x join public.opportunities o on o.id=x.opportunity left join jv_exam.attempt b on b.paper=x.id and b.student=u
    where x.published and (d->>'opportunity' is null or x.opportunity=(d->>'opportunity')::uuid)
    and (b.id is not null or (x.closes>now() and jv_exam.eligible(x,u) is not null))),'[]');
 end if;
 select * into p from jv_exam.paper where id=pid and published;
 if p.id is null then raise exception 'Assessment unavailable'; end if;
 select * into a from jv_exam.attempt where paper=pid and student=u for update;
 t:=clock_timestamp();
 if a.id is null then
  ref:=jv_exam.eligible(p,u);
  if ref is null then raise exception 'You need an eligible application, solo registration or team captain account.'; end if;
  if p_op='start' then
   if t<p.opens or t>=p.closes then raise exception 'Outside the permitted start window'; end if;
   if d->>'consent' is distinct from 'adult-monitoring-v1' then raise exception 'Consent required'; end if;
   if (p.kind='interview' or (p.settings->>'photos')::int+(p.settings->>'audio')::int+(p.settings->>'extra')::int>0)
    and not exists(select from jv_exam.runtime where ready>t-interval '10 minutes') then raise exception 'Google Drive is unavailable. Try the equipment check again.'; end if;
   select jsonb_agg(value->>'id' order by case when p.settings->>'shuffle'='true' then random() else ordinality end)
    into seq from jsonb_array_elements(p.questions) with ordinality;
   insert into jv_exam.attempt(paper,student,registration,application,device,started,deadline,consent,sequence,current_q,switched)
    values(p.id,u,case when p.round_id is not null then ref end,case when p.round_id is null then ref end,
    (d->>'device')::uuid,t,t+p.duration*interval '1 second',d->>'consent',seq,seq->>0,t) returning * into a;
  elsif p_op<>'read' then raise exception 'Start the assessment first'; end if;
 end if;
 if a.submitted is null and t>=a.deadline then
  perform jv_exam.finish(p,a,'time');
  select * into a from jv_exam.attempt where id=a.id;
 end if;
 if a.id is not null and a.submitted is null and p_op<>'read' and a.device is distinct from (d->>'device')::uuid then
  raise exception 'Return to the browser that started this attempt';
 end if;
 if p_op='appeal' and a.submitted is not null and length(trim(d->>'appeal')) between 5 and 2000 and a.appeal is null then
  if t>greatest(a.submitted,p.updated)+interval '48 hours' then raise exception 'Appeal window closed'; end if;
  update jv_exam.attempt set appeal=d->>'appeal' where id=a.id returning * into a;
 end if;
 if a.id is not null and a.submitted is null and p_op in ('save','move','submit','event') then
  select value into q from jsonb_array_elements(p.questions) where value->>'id'=a.current_q;
  allowance:=coalesce((q->>'seconds')::int,0);
  used:=coalesce((a.spent->>a.current_q)::numeric,0)+extract(epoch from t-a.switched);
  if p_op='event' then
   event:=d->>'event';
   if event not in ('away','paste','noise','movement','camera','multiple','missing','resize','interrupt','upload','fullscreen','gaze','monitor') or event is null then raise exception 'Invalid incident'; end if;
   if event='away' and (a.last_strike is null or t-a.last_strike>interval '3 seconds') then
    a.last_strike:=t; a.strikes:=a.strikes+1;
   end if;
   if jsonb_array_length(a.events)<150 then a.events:=a.events||jsonb_build_array(jsonb_build_object('at',t,'type',event)); end if;
   update jv_exam.attempt set events=a.events,strikes=a.strikes,last_strike=a.last_strike where id=a.id;
   if a.strikes>=2 then perform jv_exam.finish(p,a,'rule'); end if;
  else
   if d->>'current' is distinct from a.current_q or (d->>'rev')::int is distinct from a.rev then raise exception 'Attempt updated. Refresh to resume.'; end if;
   if p.kind='quiz' and d?'answer' and length(d->>'answer')<=8000 then
    if allowance=0 or used<allowance then
     a.answers:=jsonb_set(a.answers,array[a.current_q],to_jsonb(coalesce(d->>'answer','')));
    elsif coalesce(a.answers->>a.current_q,'')<>d->>'answer' then status:='Answer arrived after question expiry. Last saved answer kept.'; end if;
   end if;
   if d?'flags' and jsonb_typeof(d->'flags')='array' and octet_length((d->'flags')::text)<5000 then a.flags:=d->'flags'; end if;
   if p_op='move' then
    target:=d->>'target';
    if target is null or not (a.sequence ? target) then raise exception 'Unknown question'; end if;
    if p.kind='interview' and not exists(select from jv_exam.media where attempt=a.id and slot='video-'||(select count(*)::text from jsonb_object_keys(a.spent)) and drive_id is not null) then raise exception 'Save your recorded answer first'; end if;
    if p.kind='interview' and target is distinct from (a.sequence->>((select count(*)::int from jsonb_object_keys(a.spent))+1)) then raise exception 'Return to the current interview question'; end if;
    a.spent:=jsonb_set(a.spent,array[a.current_q],to_jsonb(used)); a.current_q:=target; a.switched:=t;
   end if;
   update jv_exam.attempt set answers=a.answers,flags=a.flags,spent=a.spent,current_q=a.current_q,switched=a.switched,rev=rev+1 where id=a.id returning * into a;
   if p_op='submit' then
    if p.kind='interview' and (select count(*) from jv_exam.media where attempt=a.id and slot like 'video-%' and drive_id is not null)<jsonb_array_length(p.questions)
     then raise exception 'Wait for all interview clips to finish saving'; end if;
    perform jv_exam.finish(p,a,'student');
   end if;
  end if;
  select * into a from jv_exam.attempt where id=a.id;
 end if;
 result:=jsonb_build_object('id',p.id,'title',p.title,'kind',p.kind,'settings',p.settings,'count',jsonb_array_length(p.questions),
  'duration',p.duration,'opens',p.opens,'closes',p.closes,'released',p.released,'now',clock_timestamp(),'message',status);
 if a.id is null then return result; end if;
 result:=result||jsonb_build_object('attempt',a.id,'started',a.started,'deadline',a.deadline,'submitted',a.submitted,'reason',a.reason,
  'missingMedia',case when p.kind='interview' and a.submitted is not null and a.submitted>now()-interval '15 days' then
  (select count(*) from jv_exam.media where attempt=a.id and slot like 'video-%' and drive_id is not null)<jsonb_array_length(p.questions) else false end,
  'strikes',a.strikes,'appeal',a.appeal,'resolution',a.resolution,'rev',a.rev);
 if a.submitted is not null then
  if p.released then
   result:=result||jsonb_build_object('decision',a.decision,'maximum',(select sum((value->>'points')::numeric) from jsonb_array_elements(p.questions)));
   if p.settings->>'scores'='true' then result:=result||jsonb_build_object('score',a.score); end if;
   if p.settings->>'solutions'='true' and p.kind='quiz' then result:=result||jsonb_build_object('solutions',p.questions,'answers',a.answers); end if;
   if p.settings->>'ranking'='true' then
    result:=result||jsonb_build_object('ranking',(select jsonb_agg(jsonb_build_object('rank',r,'mine',student=u,'score',case when p.settings->>'scores'='true' then score end) order by r)
     from (select student,score,row_number() over(order by score desc,submitted-started,id) r from jv_exam.attempt where paper=p.id and submitted is not null) ranks where r<=10 or student=u));
   end if;
  end if;
  return result;
 end if;
 if p_op='read' then return result||jsonb_build_object('otherDevice',a.device is distinct from (d->>'device')::uuid); end if;
 result:=result||jsonb_build_object('current',a.current_q,'switched',a.switched,'spent',a.spent,'flags',a.flags);
 if p_op in ('start','move','save') then
  result:=result||jsonb_build_object('saved',a.answers->>a.current_q);
 end if;
 if p_op='start' or (p.kind='interview' and p_op='move') then
  result:=result||jsonb_build_object('sequence',a.sequence,'answers',a.answers,'files',coalesce((select jsonb_agg(slot) from jv_exam.media where attempt=a.id and drive_id is not null),'[]'),
   'questions',(select jsonb_agg(jsonb_build_object('id',x->>'id','text',x->>'text','options',x->'options','type',x->>'type',
    'image',x->>'image','points',x->'points','seconds',x->'seconds','penalty',x->'penalty'))
    from jsonb_array_elements(p.questions) x where p.kind='quiz' or x->>'id'=a.current_q));
 end if;
 return result;
end $$;
revoke all on function public.assessment_student(text,jsonb) from public,anon;
grant execute on function public.assessment_student(text,jsonb) to authenticated;

-- Accessible only via the media edge function, which authenticates the student/admin.
create function public.assessment_media(p_op text,p_data jsonb) returns jsonb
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
revoke all on all functions in schema jv_exam from public,anon,authenticated;
revoke all on all tables in schema jv_exam from public,anon,authenticated;

-- Hosted scheduling
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('javlin-assessment-close','* * * * *','select jv_exam.maintenance()');
select cron.schedule('javlin-assessment-purge','*/5 * * * *',$job$
 select net.http_post(
  url:='https://impbwhaigoqjtxzyqvct.supabase.co/functions/v1/assessment-media',
  body:=jsonb_build_object('action','purge','token',cron_key),timeout_milliseconds:=45000)
 from jv_exam.runtime where exists(select from jv_exam.media where expires<=now())
$job$);
