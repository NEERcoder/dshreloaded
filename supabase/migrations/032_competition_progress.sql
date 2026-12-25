-- Eligibility is a registration property. Submission and scoring belong to rounds.
alter table public.competition_registrations
  drop constraint competition_registrations_status_check,
  add constraint competition_registrations_status_check check(status in ('incomplete','registered','withdrawn')),
  drop constraint competition_registrations_solo_unique;
-- A withdrawn solo entry must not prevent its owner from captaining a team.
create unique index competition_solo_participant on public.competition_registrations(competition_id,participant_user_id)
  where team_id is null;
alter table public.competition_round_entries
  drop constraint competition_round_entries_status_check,
  add constraint competition_round_entries_status_check check(status in ('pending','registered','submitted','completed','qualified','not_selected')),
  add column submitted_at timestamptz;

create function jv_exam.record_submission() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.competition_round_entries as e (registration_id,round_id,status,submitted_at)
  select r.id,p.round_id,'submitted',new.submitted
  from jv_exam.paper p join public.competition_registrations r on r.competition_id=p.opportunity
  where p.id=new.paper and p.round_id is not null and r.id=new.registration
  on conflict(registration_id,round_id) do update
    set submitted_at=greatest(e.submitted_at,excluded.submitted_at),
        status=case when e.status in ('qualified','not_selected','completed') then e.status else 'submitted' end;
  return new;
end $$;
create trigger record_submission after update of submitted on jv_exam.attempt for each row
 when (old.submitted is null and new.submitted is not null and new.registration is not null)
 execute function jv_exam.record_submission();

insert into public.competition_round_entries as e(registration_id,round_id,status,submitted_at)
select r.id,p.round_id,'submitted',max(a.submitted) from jv_exam.attempt a
 join jv_exam.paper p on p.id=a.paper
 join public.competition_registrations r on r.id=a.registration and r.competition_id=p.opportunity
 where a.submitted is not null and p.round_id is not null group by r.id,p.round_id
on conflict(registration_id,round_id) do update set submitted_at=excluded.submitted_at,
 status=case when e.status in ('qualified','not_selected','completed') then e.status else 'submitted' end;

-- Recalculate under the same team row lock as code joins and approvals.
create function jv_exam.sync_entry(k uuid) returns void language plpgsql security definer set search_path='' as $$
declare t public.competition_teams; o public.opportunities; n int; snapshot jsonb; next_status text;
begin
 select * into t from public.competition_teams where id=k for update;
 if not found then return; end if;
 select * into o from public.opportunities where id=t.competition_id;
 if not found or not public.competition_registration_open(o.id) then return; end if;
 if t.status <> 'active' then
    update public.competition_registrations set status='withdrawn' where team_id=k and status<>'withdrawn';
    return;
 end if;
 if o.status<>'published' or not o.team_formation_enabled or o.category<>'competition' then return; end if;
 select count(*),coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,
   'full_name',nullif(p.full_name,''),'role',m.role) order by m.joined_at),'[]'::jsonb)
 into n,snapshot from public.competition_team_members m
 left join public.profiles p on p.user_id=m.user_id where m.team_id=k;
 next_status:=case when n>=coalesce(o.min_team_size,1) and (o.max_team_size is null or n<=o.max_team_size)
   and exists(select from public.competition_team_members where team_id=k and user_id=t.captain_user_id)
   then 'registered' else 'incomplete' end;
 insert into public.competition_registrations as r(competition_id,registration_type,participant_user_id,team_id,roster_snapshot,status)
 values(o.id,'team',t.captain_user_id,k,snapshot,next_status)
 on conflict(team_id) where team_id is not null do update set
   participant_user_id=excluded.participant_user_id,roster_snapshot=excluded.roster_snapshot,
   status=case when r.status='withdrawn' then 'withdrawn' else excluded.status end,
   registered_at=case when r.status='incomplete' and excluded.status='registered' then now() else r.registered_at end;
end $$;

create function jv_exam.sync_roster() returns trigger language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if tg_table_name='opportunities' then
   for k in select id from public.competition_teams where competition_id=new.id and status='active' order by id loop
     perform jv_exam.sync_entry(k);
   end loop;
 elsif tg_table_name='competition_teams' then
   perform jv_exam.sync_entry(new.id);
 else
   perform jv_exam.sync_entry(case when tg_op='DELETE' then old.team_id else new.team_id end);
 end if;
 return null;
end $$;
create trigger sync_team_members after insert or delete or update of role on public.competition_team_members
 for each row execute function jv_exam.sync_roster();
create trigger sync_team_owner after update of captain_user_id,status on public.competition_teams
 for each row execute function jv_exam.sync_roster();
create trigger sync_team_limits after update of min_team_size,max_team_size,team_formation_enabled,status on public.opportunities
 for each row when (new.category='competition' and (new.min_team_size is distinct from old.min_team_size
 or new.max_team_size is distinct from old.max_team_size or new.status is distinct from old.status
 or new.team_formation_enabled is distinct from old.team_formation_enabled)) execute function jv_exam.sync_roster();

create or replace function public.competition_discoverable_teams(p_competition_id uuid)
returns table(id uuid,name text,member_count integer,places_available integer,recruiting boolean)
language sql stable security definer set search_path='' as $$
 select t.id,t.name,c.n,case when o.max_team_size is null then null else greatest(o.max_team_size-c.n,0)::integer end,
 public.competition_registration_open(o.id) and (o.max_team_size is null or c.n<o.max_team_size)
 from public.competition_teams t join public.opportunities o on o.id=t.competition_id
 cross join lateral (select count(*)::integer n from public.competition_team_members m where m.team_id=t.id)c
 where t.competition_id=p_competition_id and t.status='active' and o.status='published' and o.team_formation_enabled
 and c.n>0 and (o.max_team_size is null or c.n<o.max_team_size)
 and not exists(select from public.competition_registrations r where r.team_id=t.id and r.status='withdrawn');
$$;

create or replace function public.check_crew_open() returns trigger language plpgsql security definer set search_path='' as $$
declare crew public.competition_teams;
begin
 select * into crew from public.competition_teams where id=new.team_id for update;
 if crew.status is distinct from 'active' or not exists(select from public.opportunities where id=crew.competition_id and category='competition' and status='published')
 then raise exception 'Roster closed'; end if;
 if tg_table_name='competition_team_join_requests' and not exists(
  select from public.competition_discoverable_teams(crew.competition_id) where id=new.team_id and recruiting
 ) then raise exception 'This team is no longer recruiting'; end if;
 perform pg_advisory_xact_lock(hashtextextended(crew.competition_id::text||new.user_id::text,0));
 if exists(select from public.competition_registrations where competition_id=crew.competition_id
  and team_id is null and participant_user_id=new.user_id and status='registered')
 then raise exception 'Withdraw the solo entry before joining a team.'; end if;
 return new;
end $$;
drop trigger if exists check_crew_open on public.competition_team_members;
create trigger check_crew_open before insert on public.competition_team_members for each row execute function public.check_crew_open();
drop trigger if exists check_recruiting on public.competition_team_join_requests;
create trigger check_recruiting before insert on public.competition_team_join_requests for each row execute function public.check_crew_open();

-- Solo re-entry reuses the original id and any previous attempt.
create or replace function public.register_for_competition_solo(p_competition_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); o public.opportunities; k uuid;
begin
 if u is null then raise exception 'Sign in to register'; end if;
 select * into o from public.opportunities where id=p_competition_id for share;
 if not found or o.status<>'published' or o.category<>'competition' or not o.team_formation_enabled or not public.competition_registration_open(o.id)
 then raise exception 'Registration closed'; end if;
 if o.min_team_size>1 then raise exception 'A team is required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(o.id::text||u::text,0));
 if exists(select from public.competition_team_members m join public.competition_teams t on t.id=m.team_id
  where t.competition_id=o.id and t.status='active' and m.user_id=u)
 then raise exception 'Leave your current team before registering solo.'; end if;
 insert into public.competition_registrations as r(competition_id,registration_type,participant_user_id,roster_snapshot,status)
 values(o.id,'solo',u,jsonb_build_array(jsonb_build_object('user_id',u,'full_name',(select full_name from public.profiles where user_id=u limit 1))),'registered')
 on conflict(competition_id,participant_user_id) where team_id is null do update
 set status='registered',registered_at=case when r.status='withdrawn' then now() else r.registered_at end returning id into k;
 return k;
end $$;

CREATE OR REPLACE FUNCTION public.guard_competition_team_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_team public.competition_teams;
  v_competition public.opportunities;
  v_members int;
  v_other_teams int;
begin
  select * into v_team from public.competition_teams where id = coalesce(new.team_id, old.team_id) for update;
  if not found then
    raise exception 'Team no longer exists';
  end if;

  select * into v_competition from public.opportunities where id = v_team.competition_id;
  if not found then
    raise exception 'Competition no longer exists';
  end if;

  if not public.competition_registration_open(v_team.competition_id) then
    raise exception 'The deadline for % has passed — team rosters are locked.', v_competition.title;
  end if;

  if tg_op='UPDATE' and (old.user_id,old.team_id) is distinct from (new.user_id,new.team_id) then
    raise exception 'Membership cannot be reassigned';
  end if;
  if tg_op = 'DELETE' then
    if old.user_id=v_team.captain_user_id and v_team.status='active' then
      raise exception 'Transfer captaincy or disband the team first.';
    end if;
    return old;
  end if;

  -- One student, one team per competition.
  if tg_op = 'INSERT' then
    select count(*) into v_other_teams
    from public.competition_team_members m
    join public.competition_teams t on t.id = m.team_id
    where m.user_id = new.user_id
      and t.competition_id = v_team.competition_id
      and t.status='active' and m.team_id <> new.team_id;

    if v_other_teams > 0 then
      raise exception 'You are already on a team for this competition';
    end if;
  end if;

  select count(*) into v_members
  from public.competition_team_members
  where team_id = new.team_id;

  -- An UPDATE does not change the headcount; an INSERT adds one unless the
  -- row already existed (which the unique index would have caught anyway).
  if tg_op = 'INSERT' and v_competition.max_team_size is not null
     and v_members + 1 > v_competition.max_team_size then
    raise exception 'This team is full (maximum % members)', v_competition.max_team_size;
  end if;

  if not v_competition.team_formation_enabled then
    raise exception 'Team formation is not enabled for this competition';
  end if;

  return new;
end;
$function$
;

create function public.transfer_competition_captain(p_team uuid, p_member uuid) returns void
language plpgsql security definer set search_path='' as $$
declare t public.competition_teams;
begin
 select * into t from public.competition_teams where id=p_team for update;
 if not found or auth.uid() is null or t.captain_user_id<>auth.uid() or t.status<>'active'
 or not public.competition_registration_open(t.competition_id) then raise exception 'Captain transfer unavailable'; end if;
 if not exists(select from public.competition_team_members where team_id=t.id and user_id=p_member)
 then raise exception 'Choose a current teammate'; end if;
 if exists(select from jv_exam.attempt a join public.competition_registrations r on r.id=a.registration
  where r.team_id=t.id and a.submitted is null) then raise exception 'Finish the active assessment first'; end if;
 update public.competition_teams set captain_user_id=p_member where id=t.id;
 update public.competition_team_members set role=case when user_id=p_member then 'captain' else 'member' end
  where team_id=t.id and user_id in (p_member,t.captain_user_id);
end $$;
revoke all on function public.transfer_competition_captain(uuid,uuid) from public,anon;
grant execute on function public.transfer_competition_captain(uuid,uuid) to authenticated;

-- Only a participant or current member receives the private entry summary.
create or replace function public.my_competition_registration(p_competition_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object(
  'registrationId',r.id,'registrationType',r.registration_type,'registeredAt',r.registered_at,'status',r.status,
  'teamId',r.team_id,'teamName',t.name,'captain',t.captain_user_id=auth.uid(),
  'memberCount',jsonb_array_length(r.roster_snapshot),
  'submitted',exists(select from public.competition_round_entries e where e.registration_id=r.id and e.submitted_at is not null))
 from public.competition_registrations r left join public.competition_teams t on t.id=r.team_id
 where r.competition_id=p_competition_id and (
  (r.team_id is null and r.participant_user_id=auth.uid() and r.status<>'withdrawn') or
  (t.status='active' and exists(select from public.competition_team_members m where m.team_id=r.team_id and m.user_id=auth.uid())))
 order by (r.status='registered') desc,r.updated_at desc limit 1),'{}'::jsonb);
$$;

-- An implicit entry for an open round is not an invitation. Explicit invitations
-- still require a real registered or qualified row in competition_round_entries.
create function public.competition_round_progress(p_ids uuid[])
returns table(registration_id uuid,round_id text,status text)
language sql stable security definer set search_path='' as $$
 select r.id,s.value->>'id',coalesce(e.status,case when exists(
   select from jv_exam.paper p where p.opportunity=o.id and p.round_id=s.value->>'id'
    and p.published and p.settings->>'invite'='true') then 'pending' else 'registered' end)
 from public.competition_registrations r join public.opportunities o on o.id=r.competition_id
 cross join lateral jsonb_array_elements(coalesce(o.rounds,'[]'::jsonb)) s
 left join public.competition_round_entries e on e.registration_id=r.id and e.round_id=s.value->>'id'
 where r.id=any(p_ids) and r.status='registered' and (public.is_admin() or
 (r.team_id is null and r.participant_user_id=auth.uid()) or exists(
 select from public.competition_team_members m where m.team_id=r.team_id and m.user_id=auth.uid()));
$$;
revoke all on function public.competition_round_progress(uuid[]) from public,anon;
grant execute on function public.competition_round_progress(uuid[]) to authenticated;
revoke all on function jv_exam.sync_roster(),jv_exam.sync_entry(uuid),jv_exam.record_submission(),public.check_crew_open() from public,anon,authenticated;

-- Do not reopen withdrawn or historical entries.
do $$
declare k uuid;
begin
 for k in select id from public.competition_teams where status='active' and public.competition_registration_open(competition_id)
 loop perform jv_exam.sync_entry(k); end loop;
end $$;
