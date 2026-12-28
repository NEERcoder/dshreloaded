-- One recipient-owned inbox for existing connection, opportunity and assessment events.
-- Older deployments already have subject/destination and the four javlin_* triggers.
-- Use those trigger names to avoid sending the original events twice.
alter table public.student_notifications
  add column if not exists subject text,
  add column if not exists destination uuid;
alter table public.student_notifications drop constraint if exists student_notifications_type_check,
  add constraint student_notifications_type_check check (type in (
    'connection_request','connection_accepted','registered','incomplete','withdrawn',
    'applied','application_under_review','application_shortlisted','application_selected',
    'application_rejected','application_withdrawn','team_request','team_invite','team_approved',
    'team_rejected','team_captain','round_live','round_submitted','round_qualified',
    'round_not_selected','round_completed','assessment_scheduled','assessment_submitted',
    'assessment_results','appeal_resolved'
  ));

-- The existing private schema is not exposed to the Data API. Clients can still
-- only read their own rows and update read_at. No scores, answers or invite codes.
create or replace function jv_exam.inbox_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  kind text; label text; dest uuid; recipient uuid; actor uuid;
  crew public.competition_teams; stage jsonb; reg public.competition_registrations;
begin
  if tg_table_name='competition_registrations' then
    if tg_op='UPDATE' and old.status is not distinct from new.status then return new; end if;
    reg := new;
    kind := reg.status;
    dest := reg.competition_id;
    select title into label from public.opportunities where id=dest;
  elsif tg_table_name='internship_applications' then
    if tg_op='UPDATE' and old.status is not distinct from new.status then return new; end if;
    kind := case when tg_op='INSERT' or new.status='submitted' then 'applied' else 'application_'||new.status end;
    label := new.internship_title; dest := new.internship_id; recipient := new.student_id;
  elsif tg_table_name='competition_team_join_requests' then
    select * into crew from public.competition_teams where id=new.team_id;
    label := crew.name; dest := crew.id;
    if tg_op='INSERT' then
      if new.status<>'pending' then raise exception 'A new request must be pending'; end if;
      kind := 'team_request'; recipient := crew.captain_user_id; actor := new.user_id;
    elsif old.status='pending' and new.status in ('approved','rejected') then
      kind := 'team_'||new.status; recipient := new.user_id;
    end if;
  elsif tg_table_name='competition_teams' then
    kind := 'team_captain'; recipient := new.captain_user_id; label := new.name; dest := new.id;
  elsif tg_table_name='opportunities' then
    if new.status<>'published' then return new; end if;
    for stage in select value from jsonb_array_elements(coalesce(new.rounds,'[]'::jsonb))
      where value->>'state'='live'
    loop
      if old.status is distinct from 'published' or not exists (
        select from jsonb_array_elements(coalesce(old.rounds,'[]'::jsonb)) r
        where r->>'id'=stage->>'id' and r->>'state'='live'
      ) then
        insert into public.student_notifications(user_id,type,subject,destination)
        select distinct coalesce(m.user_id,r.participant_user_id),'round_live',
          concat_ws(' · ',new.title,stage->>'title'),new.id
        from public.competition_registrations r
        left join public.competition_team_members m on m.team_id=r.team_id
        where r.competition_id=new.id and r.status='registered'
          and coalesce(m.user_id,r.participant_user_id) is not null;
      end if;
    end loop;
    return new;
  elsif tg_table_name='competition_round_entries' then
    if new.status not in ('submitted','qualified','not_selected','completed')
       or (tg_op='UPDATE' and old.status is not distinct from new.status) then return new; end if;
    select * into reg from public.competition_registrations where id=new.registration_id;
    if not found or reg.status='withdrawn' then return new; end if;
    kind := 'round_'||new.status;
    dest := reg.competition_id;
    select concat_ws(' · ',o.title,(select r->>'title' from jsonb_array_elements(o.rounds) r
      where r->>'id'=new.round_id limit 1)) into label from public.opportunities o where o.id=dest;
  elsif tg_table_name='attempt' then
    -- Competition submissions already create a round entry for all participants.
    if old.submitted is null and new.submitted is not null and new.registration is null then
      kind := 'assessment_submitted';
    elsif nullif(new.resolution,'') is not null and old.resolution is distinct from new.resolution then
      kind := 'appeal_resolved';
    else return new;
    end if;
    select title into label from jv_exam.paper where id=new.paper;
    dest := new.paper; recipient := new.student;
  elsif tg_table_name='paper' then
    if new.released and (tg_op='INSERT' or not old.released) then
      insert into public.student_notifications(user_id,type,subject,destination)
      select distinct a.student,'assessment_results',new.title,new.id
      from jv_exam.attempt a join auth.users u on u.id=a.student
      where a.paper=new.id and a.submitted is not null;
    elsif new.published and (tg_op='INSERT' or not old.published) and new.closes>now() then
      insert into public.student_notifications(user_id,type,subject,destination)
      select candidate,'assessment_scheduled',new.title,new.id from (
        select coalesce(t.captain_user_id,r.participant_user_id) as candidate
        from public.competition_registrations r left join public.competition_teams t on t.id=r.team_id
        where new.round_id is not null and r.competition_id=new.opportunity and r.status='registered'
        union select student_id from public.internship_applications
        where new.round_id is null and internship_id=new.opportunity
      ) candidates where candidate is not null and jv_exam.eligible(new,candidate) is not null;
    end if;
    return new;
  end if;

  if kind is null then return new; end if;
  insert into public.student_notifications(user_id,type,subject,destination,actor_user_id)
  select u.id,kind,label,dest,actor from auth.users u
  join (
    select recipient as uid where recipient is not null
    union select reg.participant_user_id where reg.team_id is null
    union select user_id from public.competition_team_members where team_id=reg.team_id
  ) members on members.uid=u.id;
  return new;
end
$$;
revoke all on function jv_exam.inbox_event() from public,anon,authenticated;

create or replace trigger javlin_registered after insert or update of status on public.competition_registrations
 for each row execute function jv_exam.inbox_event();
create or replace trigger javlin_applied after insert or update of status on public.internship_applications
 for each row execute function jv_exam.inbox_event();
create or replace trigger javlin_team_change after insert or update of status on public.competition_team_join_requests
 for each row execute function jv_exam.inbox_event();
create or replace trigger javlin_team_captain after update of captain_user_id on public.competition_teams
 for each row when (old.captain_user_id is distinct from new.captain_user_id) execute function jv_exam.inbox_event();
create or replace trigger javlin_live after update of rounds,status on public.opportunities
 for each row execute function jv_exam.inbox_event();
create or replace trigger javlin_round_update after insert or update of status on public.competition_round_entries
 for each row execute function jv_exam.inbox_event();
create or replace trigger javlin_assessment_update after update of submitted,resolution on jv_exam.attempt
 for each row execute function jv_exam.inbox_event();
create or replace trigger javlin_paper_update after insert or update of published,released on jv_exam.paper
 for each row execute function jv_exam.inbox_event();

-- Publish the RLS-protected inbox alone. Local test databases may have no Realtime publication.
do $$
begin
 if exists(select from pg_publication where pubname='supabase_realtime')
 and not exists(select from pg_publication_tables where pubname='supabase_realtime'
   and schemaname='public' and tablename='student_notifications') then
   alter publication supabase_realtime add table public.student_notifications;
 end if;
end $$;
