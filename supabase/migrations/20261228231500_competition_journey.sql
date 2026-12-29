-- Only consented students participate in recruitment. No contact details are
-- copied into roster previews or the public student directory.
create table jv_student.entry_consent(
 competition_id uuid references public.opportunities on delete cascade,
 student uuid references auth.users on delete cascade,
 agreed_at timestamptz not null default now(),seeking boolean not null default false,
 primary key(competition_id,student)
);
create index entry_consent_student on jv_student.entry_consent(student);
revoke all on jv_student.entry_consent from public,anon,authenticated;

create function jv_student.roster_locked(k uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.competition_teams t join public.opportunities o on o.id=t.competition_id
  where t.id=k and t.status='active' and (
   (o.max_team_size is not null and (select count(*) from public.competition_team_members where team_id=k)>=o.max_team_size)
   or exists(select from public.competition_registrations r join jv_exam.attempt a on a.registration=r.id where r.team_id=k)))
$$;
create function jv_student.guard_roster() returns trigger language plpgsql security definer set search_path='' as $$
declare k uuid; c uuid;
begin
 if tg_table_name='competition_teams' then
  k:=old.id;
  if tg_op='UPDATE' and old.competition_id is distinct from new.competition_id then raise exception 'A team cannot change competition.'; end if;
 elsif tg_table_name='competition_registrations' then
  if tg_op='UPDATE' and new.status<>'withdrawn' then return new; end if;
  k:=old.team_id;
  if k is null and exists(select from jv_exam.attempt where registration=old.id) then
   raise exception 'Your round has started. Registration is locked.';
  end if;
 else
  k:=case when tg_op='INSERT' then new.team_id else old.team_id end;
 end if;
 if k is not null then
  select competition_id into c from public.competition_teams where id=k for update;
  if jv_student.roster_locked(k) then raise exception 'Team locked. A full team or a team that started a round cannot change its roster.'; end if;
  if tg_op='INSERT' then
   if not exists(select from jv_student.entry_consent where competition_id=c and student=new.user_id) then
    raise exception 'Review your profile and agree to share your details before joining.';
   end if;
   if tg_table_name='competition_team_members' then
    update jv_student.entry_consent set seeking=false where competition_id=c and student=new.user_id;
   end if;
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger lock_team before delete or update of status,competition_id,captain_user_id on public.competition_teams
 for each row execute function jv_student.guard_roster();
create trigger lock_members before delete or insert or update on public.competition_team_members
 for each row execute function jv_student.guard_roster();
create trigger lock_withdrawal before delete or update of status on public.competition_registrations
 for each row execute function jv_student.guard_roster();
create trigger consent_requests before insert on public.competition_team_join_requests
 for each row execute function jv_student.guard_roster();

create function jv_student.solo_consent() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.team_id is null and new.status='registered' and (tg_op='INSERT' or old.status='withdrawn') then
  update jv_student.entry_consent set seeking=false where competition_id=new.competition_id and student=new.participant_user_id;
  if not found then raise exception 'Review your profile before registering.'; end if;
 end if;
 return new;
end $$;
create trigger consent_solo before insert or update of status on public.competition_registrations
 for each row execute function jv_student.solo_consent();
revoke all on function jv_student.guard_roster(),jv_student.roster_locked(uuid),jv_student.solo_consent() from public,anon,authenticated;

create function jv_student.player(k uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('userId',k,'fullName',coalesce(nullif(p.full_name,''),'Student'),
  'avatarUrl',p.avatar_url,'collegeName',coalesce(c.name,''),'collegeSlug',coalesce(c.slug,''),
  'collegeId',p.college_id,'course',p.course,'yearOfStudy',p.year_of_study,'isPublic',p.is_public,
  'headline',p.headline,'instagramHandle',case when p.is_public then p.instagram_handle end)
 from public.profiles p left join public.colleges c on c.id=p.college_id where p.user_id=k
$$;
revoke all on function jv_student.player(uuid) from public,anon,authenticated;
create function jv_student.available(c uuid,k uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from public.competition_team_members m join public.competition_teams t on t.id=m.team_id
   where t.competition_id=c and t.status='active' and m.user_id=k)
 and not exists(select from public.competition_registrations where competition_id=c and participant_user_id=k and status='registered')
$$;
revoke all on function jv_student.available(uuid,uuid) from public,anon,authenticated;

create function jv_student.room(c uuid, op text, target uuid, value text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); mine public.competition_teams; captain boolean; allowed boolean; seeking_now boolean;
 own jsonb; teams jsonb; contacts jsonb; requests jsonb; invitations jsonb; candidates jsonb;
 k uuid; is_open boolean; locked boolean;
begin
 if u is null then raise exception 'Sign in to continue.'; end if;
 select public.competition_registration_open(o.id) into is_open from public.opportunities o
   where o.id=c and o.status='published' and o.team_formation_enabled and o.category='competition';
 if not found then raise exception 'This competition is unavailable.'; end if;
 if op not in ('read','browse','profile') and is_open is not true then raise exception 'Registration closed.'; end if;
 if op in ('profile','consent') then
  own:=jv_student.player(u);
  if op='profile' then
   return own || jsonb_build_object('phone',(select phone_number from public.profile_contacts where user_id=u),
     'email',(select email from auth.users where id=u));
  end if;
  if own is null or value is distinct from 'organizer-v1' then raise exception 'Complete your profile and review the sharing notice.'; end if;
  insert into jv_student.entry_consent(competition_id,student) values(c,u)
   on conflict(competition_id,student) do update set agreed_at=now();
  return 'true';
 end if;
 select x.seeking into seeking_now from jv_student.entry_consent x where x.competition_id=c and x.student=u;
 allowed:=found;
 select t.* into mine from public.competition_teams t join public.competition_team_members m on m.team_id=t.id
   where t.competition_id=c and m.user_id=u and t.status='active' limit 1;
 captain:=coalesce(mine.captain_user_id=u,false);
 locked:=not is_open or jv_student.roster_locked(mine.id);
 if op='invite' then
  if not captain or locked or target=u or target is null then raise exception 'Only a recruiting captain can invite players.'; end if;
  perform 1 from public.competition_teams where id=mine.id and captain_user_id=u and status='active' for update;
  if not found or not exists(select from public.competition_discoverable_teams(c) where id=mine.id and recruiting)
    or not (exists(select from jv_student.entry_consent where competition_id=c and student=target and seeking)
    or exists(select from public.student_connections s where s.status='accepted' and
      ((s.requester_user_id=u and s.recipient_user_id=target) or (s.recipient_user_id=u and s.requester_user_id=target))))
    or not jv_student.available(c,target) then raise exception 'This player or team is no longer available.'; end if;
  if (select count(*) from public.student_notifications where actor_user_id=u and type='team_invite' and created_at>now()-interval '24 hours')>=30
    then raise exception 'Daily invite limit reached.'; end if;
  insert into public.student_notifications(user_id,type,subject,destination,actor_user_id)
    values(target,'team_invite',mine.name,mine.id,u) on conflict do nothing;
  return 'true';
 end if;
 if op not in ('read','browse') then
  if not allowed or not jv_student.available(c,u) then raise exception 'Check your current registration first.'; end if;
  if op='seek' then
   update jv_student.entry_consent set seeking=(value='yes') where competition_id=c and student=u;
  elsif op='create' then
   if value is null or length(trim(value)) not between 1 and 60 then raise exception 'Enter a team name of up to 60 characters.'; end if;
   insert into public.competition_teams(competition_id,name,captain_user_id,status)
     values(c,trim(value),u,'active') returning id into k;
   insert into public.competition_team_members(team_id,user_id,role) values(k,u,'captain');
  elsif op='accept' then
   perform 1 from public.competition_teams where id=target and competition_id=c and status='active' for update;
   if not found or not exists(select from public.student_notifications where user_id=u and destination=target and type='team_invite')
     or not exists(select from public.competition_discoverable_teams(c) where id=target and recruiting)
     then raise exception 'This invitation is no longer available.'; end if;
   insert into public.competition_team_members(team_id,user_id,role) values(target,u,'member');
   update public.competition_team_join_requests set status='approved' where team_id=target and user_id=u and status='pending';
  else raise exception 'Choose an available action.';
  end if;
  return 'true';
 end if;
 if op='browse' and allowed and mine.id is null and is_open then
  select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,
    'invited',exists(select from public.student_notifications where user_id=u and destination=t.id and type='team_invite'),
    'pending',exists(select from public.competition_team_join_requests where user_id=u and team_id=t.id and status='pending'),
    'members',(select jsonb_agg(
      case when coalesce(p.is_public,false) or x.student is not null then jv_student.player(m.user_id)
        else jsonb_build_object('fullName','Private member') end || jsonb_build_object('captain',m.user_id=t.captain_user_id)
      order by (m.user_id=t.captain_user_id) desc,m.joined_at)
      from public.competition_team_members m left join public.profiles p on p.user_id=m.user_id
      left join jv_student.entry_consent x on x.student=m.user_id and x.competition_id=c where m.team_id=t.id)
    ) order by t.created_at desc) into teams
    from public.competition_discoverable_teams(c) d join public.competition_teams t on t.id=d.id
    where d.recruiting and not jv_student.roster_locked(t.id);
 end if;
 if mine.id is not null then
  select jsonb_agg(coalesce(jv_student.player(m.user_id),jsonb_build_object('fullName','Student')) ||
    jsonb_build_object('captain',m.user_id=mine.captain_user_id) order by (m.user_id=mine.captain_user_id) desc,m.joined_at)
    into contacts from public.competition_team_members m where m.team_id=mine.id;
 end if;
 if captain then
  select jsonb_agg(jv_student.player(q.user_id)||jsonb_build_object('requestId',q.id) order by q.created_at)
   into requests from public.competition_team_join_requests q
   where q.team_id=mine.id and q.status='pending' and jv_student.available(c,q.user_id);
  select jsonb_agg(coalesce(jv_student.player(n.user_id),jsonb_build_object('fullName','Student'))||jsonb_build_object('status',case
    when exists(select from public.competition_team_members m where m.team_id=mine.id and m.user_id=n.user_id) then 'Joined'
    when locked or not jv_student.available(c,n.user_id) then 'Unavailable'
    when exists(select from public.competition_team_join_requests q where q.team_id=mine.id and q.user_id=n.user_id and q.status='pending') then 'Requested'
    else 'Pending' end) order by n.created_at desc) into invitations
    from public.student_notifications n where n.destination=mine.id and n.type='team_invite';
  if not locked and op='browse' then
   with pool as (
     select case when s.requester_user_id=u then s.recipient_user_id else s.requester_user_id end id,true connected
       from public.student_connections s where s.status='accepted' and u in (s.requester_user_id,s.recipient_user_id)
     union all select student,false from jv_student.entry_consent where competition_id=c and seeking
   )
   select jsonb_agg(jv_student.player(a.id)||jsonb_build_object('connected',a.connected,'seeking',a.seeking) order by p.full_name)
     into candidates from (select id,bool_or(connected) connected,bool_or(not connected) seeking from pool group by id) a
     join public.profiles p on p.user_id=a.id where a.id<>u and jv_student.available(c,a.id);
  end if;
 end if;
 return jsonb_build_object('teams',coalesce(teams,'[]'),'seeking',coalesce(seeking_now,false),
  'members',coalesce(contacts,'[]'),'requests',coalesce(requests,'[]'),'invites',coalesce(invitations,'[]'),
  'candidates',coalesce(candidates,'[]'),'locked',locked,'code',case when not locked then mine.invite_code end);
end $$;
create function public.competition_room(c uuid,op text,target uuid default null,value text default null) returns jsonb
language sql security invoker set search_path='' as $$ select jv_student.room(c,op,target,value) $$;
revoke all on function public.competition_room(uuid,text,uuid,text),jv_student.room(uuid,text,uuid,text) from public,anon;
grant execute on function public.competition_room(uuid,text,uuid,text),jv_student.room(uuid,text,uuid,text) to authenticated;

-- Registration qualifies students for round one. Later invite-only papers
-- require a shortlist from the preceding round. Internship rules stay intact.
create or replace function jv_exam.eligible(p jv_exam.paper, candidate_id uuid) returns uuid language plpgsql stable set search_path='' as $$
declare k uuid; stages jsonb; pos integer;
begin
 if not exists(select from public.opportunities where id=p.opportunity and status='published') then return null; end if;
 if p.round_id is not null then
  select rounds into stages from public.opportunities where id=p.opportunity;
  select n::int into pos from jsonb_array_elements(stages) with ordinality s(stage,n) where stage->>'id'=p.round_id;
  if pos is null or coalesce(stages->(pos-1)->>'phase','live')<>'live' then return null; end if;
  select r.id into k from public.competition_registrations r
   left join public.competition_teams t on t.id=r.team_id
   left join public.competition_round_entries e on e.registration_id=r.id and e.round_id=p.round_id
   left join public.competition_round_entries prev on prev.registration_id=r.id and prev.round_id=stages->(pos-2)->>'id' and pos>1
   where r.competition_id=p.opportunity and r.status='registered'
   and ((r.team_id is null and r.participant_user_id=candidate_id) or (r.team_id is not null and t.captain_user_id=candidate_id))
   and coalesce(e.status,'registered')='registered'
   and not exists(select from public.competition_round_entries denied where denied.registration_id=r.id and denied.status='not_selected')
   and (pos=1 or prev.status='qualified' or (prev.submitted_at is not null and
     (not coalesce((p.settings->>'invite')::boolean,false) or e.status='registered'))) limit 1;
 else
  select a.id into k from public.internship_applications a where a.internship_id=p.opportunity
    and a.student_id=candidate_id and a.status not in ('withdrawn','rejected')
    and (not coalesce((p.settings->>'invite')::boolean,false) or a.status='shortlisted') limit 1;
 end if;
 return k;
end $$;
create or replace function public.competition_round_progress(p_ids uuid[])
returns table(registration_id uuid,round_id text,status text)
language sql stable security definer set search_path='' as $$
 select r.id,s.value->>'id',coalesce(e.status,case when s.n>1 and prev.status is distinct from 'qualified' and (prev.submitted_at is null or exists(
   select from jv_exam.paper p where p.opportunity=o.id and p.round_id=s.value->>'id'
    and p.published and p.settings->>'invite'='true')) then 'pending' else 'registered' end)
 from public.competition_registrations r join public.opportunities o on o.id=r.competition_id
 cross join lateral jsonb_array_elements(coalesce(o.rounds,'[]'::jsonb)) with ordinality s(value,n)
 left join public.competition_round_entries e on e.registration_id=r.id and e.round_id=s.value->>'id'
 left join public.competition_round_entries prev on prev.registration_id=r.id and s.n>1 and prev.round_id=o.rounds->(s.n::int-2)->>'id'
 where r.id=any(p_ids) and r.status='registered' and (public.is_admin() or
 (r.team_id is null and r.participant_user_id=auth.uid()) or exists(
 select from public.competition_team_members m where m.team_id=r.team_id and m.user_id=auth.uid()));
$$;

create function jv_student.actions() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(r.competition_id,jsonb_build_object(
  'missing',greatest(coalesce(o.min_team_size,1)-jsonb_array_length(r.roster_snapshot),0),
  'result',last_entry.status,'round',live.n,'paper',case when r.participant_user_id=auth.uid() then live.id end,
  'captain',r.participant_user_id=auth.uid(),'started',live.started,'locked',jv_student.roster_locked(r.team_id)
 )),'{}')
 from public.competition_registrations r join public.opportunities o on o.id=r.competition_id
 left join lateral (
  select e.status from public.competition_round_entries e
  join jsonb_array_elements(o.rounds) with ordinality s(stage,n) on stage->>'id'=e.round_id
  where e.registration_id=r.id and e.status in ('submitted','qualified','not_selected','completed')
  order by (e.status='not_selected') desc,n desc limit 1
 ) last_entry on true
 left join lateral (
  select p.id,n,a.started is not null started
  from jv_exam.paper p join jsonb_array_elements(o.rounds) with ordinality s(stage,n) on stage->>'id'=p.round_id
  left join jv_exam.attempt a on a.paper=p.id and a.registration=r.id
  where p.opportunity=o.id and p.published and a.submitted is null
   and ((a.id is not null and a.deadline>now()) or (a.id is null and p.opens<=now() and p.closes>now()
    and jv_exam.eligible(p,r.participant_user_id)=r.id))
   and last_entry.status is distinct from 'not_selected'
  order by (a.id is not null) desc,n limit 1
 ) live on true
 where r.status in ('registered','incomplete') and (r.participant_user_id=auth.uid() or exists(
  select from public.competition_team_members m where m.team_id=r.team_id and m.user_id=auth.uid()))
$$;
create function public.competition_actions() returns jsonb language sql stable security invoker set search_path='' as $$
 select jv_student.actions()
$$;
-- Clients may only decide an actual submission. Assessment recording and
-- grading functions still run as their owner.
revoke insert,update on public.competition_round_entries from authenticated,anon,public;
create function jv_student.decide(reg uuid,stage text,decision text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.is_admin() is not true or decision is null or decision not in ('qualified','not_selected') then
  raise exception 'Choose a shortlist decision as an administrator.';
 end if;
 update public.competition_round_entries e set status=decision from public.competition_registrations r
  where r.id=reg and r.status='registered' and e.registration_id=r.id and e.round_id=stage and e.submitted_at is not null;
 if not found then raise exception 'Wait for this entry to submit the round.'; end if;
end $$;
create function public.decide_competition_round(reg uuid,stage text,decision text) returns void
language sql security invoker set search_path='' as $$ select jv_student.decide(reg,stage,decision) $$;
revoke all on function jv_student.actions(),public.competition_actions(),jv_student.decide(uuid,text,text),
 public.decide_competition_round(uuid,text,text) from public,anon;
grant execute on function jv_student.actions(),public.competition_actions(),jv_student.decide(uuid,text,text),
 public.decide_competition_round(uuid,text,text) to authenticated;

notify pgrst, 'reload schema';
