-- Private helpers, explicit public entry points. No document or per-award storage.
create function jv_student.visibility(visible boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare result boolean;
begin
 if visible is null or auth.uid() is null then raise exception 'Sign in first'; end if;
 update public.profiles set is_public=visible where user_id=auth.uid() returning is_public into result;
 if not found then raise exception 'Complete your profile first'; end if;
 return result;
end $$;
create function public.profile_visibility(visible boolean) returns boolean language sql security invoker set search_path='' as $$select jv_student.visibility(visible)$$;

create table jv_student.verify_secret(singleton boolean primary key default true check(singleton), secret uuid not null default gen_random_uuid());
insert into jv_student.verify_secret default values;
revoke all on jv_student.verify_secret from public,anon,authenticated;
-- The URL is an unlisted bearer reference. No contact information or account IDs are returned.
create function jv_student.credentials(ticket text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',x.code,'name',coalesce(nullif(p.full_name,''),'Participant'),
 'college',c.name,'competition',o.title,'organization',o.organization,'logo',o.organization_logo_url,
 'team',t.name,'issued',greatest(r.registered_at,m.joined_at)) order by r.registered_at desc),'[]')
 from public.competition_registrations r
 join public.opportunities o on o.id=r.competition_id
 left join public.competition_teams t on t.id=r.team_id
 left join public.competition_team_members m on m.team_id=t.id
 join public.profiles p on p.user_id=case when r.team_id is null then r.participant_user_id else m.user_id end
 left join public.colleges c on c.id=p.college_id
 cross join jv_student.verify_secret s
 cross join lateral (select encode(sha256(convert_to(r.id::text||p.user_id::text||s.secret::text,'UTF8')),'hex') code)x
 where r.status='registered' and o.category='competition' and (r.team_id is null or t.status='active')
 and ((ticket is null and p.user_id=auth.uid()) or (ticket is not null and ticket=x.code))
$$;
create function public.participation_certificates(ticket text default null) returns jsonb language sql stable security invoker set search_path='' as $$select jv_student.credentials(ticket)$$;
grant usage on schema jv_student to anon;
revoke all on function public.participation_certificates(text),jv_student.credentials(text) from public;
grant execute on function public.participation_certificates(text),jv_student.credentials(text) to anon,authenticated;

create table jv_student.chat_line(
 id bigint generated always as identity primary key,
 connection_id uuid references public.student_connections(id) on delete cascade,
 team_id uuid references public.competition_teams(id) on delete cascade,
 sender uuid not null references auth.users(id) on delete cascade,
 body text not null check(length(btrim(body)) between 1 and 1200),
 sent timestamptz not null default now(),
 check(num_nonnulls(connection_id,team_id)=1)
);
create index chat_connection on jv_student.chat_line(connection_id,id desc);
create index chat_team on jv_student.chat_line(team_id,id desc);
create index chat_sender on jv_student.chat_line(sender,sent);
create table jv_student.chat_exit(team_id uuid references public.competition_teams(id) on delete cascade,
 student uuid references auth.users(id) on delete cascade,primary key(team_id,student));
create index chat_exit_owner on jv_student.chat_exit(student);
revoke all on jv_student.chat_line,jv_student.chat_exit from public,anon,authenticated;
create function jv_student.finished(state text,stages jsonb) returns boolean language sql immutable set search_path='' as $$
 select state in ('closed','archived') or (coalesce(jsonb_array_length(stages),0)>0 and not exists(
  select from jsonb_array_elements(stages) r where r->>'phase' is distinct from 'completed'))
$$;
create function jv_student.dissolve() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.category='competition' and jv_student.finished(new.status,new.rounds) then
  delete from jv_student.chat_line l using public.competition_teams t where l.team_id=t.id and t.competition_id=new.id;
 end if;
 return new;
end $$;
create trigger dissolve_chat after update of status,rounds on public.opportunities for each row execute function jv_student.dissolve();
revoke all on function jv_student.dissolve(),jv_student.finished(text,jsonb) from public,anon,authenticated;

create function jv_student.rooms(u uuid) returns table(id uuid,kind text,title text,subtitle text,photo text,peer uuid)
language sql stable security definer set search_path='' as $$
 select s.id,'direct',p.full_name,case when p.is_public then c.name end,case when p.is_public then p.avatar_url end,p.user_id from public.student_connections s
 join public.profiles p on p.user_id=case when s.requester_user_id=u then s.recipient_user_id else s.requester_user_id end
 left join public.colleges c on c.id=p.college_id
 where s.status='accepted' and u in (s.requester_user_id,s.recipient_user_id)
 union all
 select t.id,'team',t.name,o.title,o.organization_logo_url,null::uuid from public.competition_teams t
 join public.competition_team_members m on m.team_id=t.id and m.user_id=u
 join public.competition_registrations r on r.team_id=t.id and r.status='registered'
 join public.opportunities o on o.id=t.competition_id
 where t.status='active' and o.status='published' and not jv_student.finished(o.status,o.rounds)
 and not exists(select from jv_student.chat_exit e where e.student=u and e.team_id=t.id)
$$;
revoke all on function jv_student.rooms(uuid) from public,anon,authenticated;

create function jv_student.chat(room uuid,action text,message text,older bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k text; d uuid; t uuid;
begin
 if u is null then raise exception 'Sign in to message'; end if;
 if action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('latest',l.id,'preview',left(l.body,72),'mine',l.sender=u) order by l.id desc nulls last,r.title),'[]')
   from jv_student.rooms(u) r left join lateral (select * from jv_student.chat_line a where
    (r.kind='direct' and a.connection_id=r.id) or (r.kind='team' and a.team_id=r.id) order by a.id desc limit 1)l on true);
 end if;
 if action in ('send','leave') then
  perform pg_advisory_xact_lock(hashtextextended(u::text,91));
  perform 1 from public.opportunities o join public.competition_teams a on a.competition_id=o.id where a.id=room for share of o;
  perform 1 from public.student_connections where id=room for share;
 end if;
 select kind into k from jv_student.rooms(u) where id=room;
 if not found then raise exception 'This conversation is no longer available.'; end if;
 if k='team' then t:=room; else d:=room; end if;
 if action='leave' and t is not null then
  insert into jv_student.chat_exit values(t,u) on conflict do nothing;
  return 'true';
 elsif action='send' then
  if message is null or message !~ '[^[:space:]]' or length(message)>1200 then raise exception 'Enter up to 1,200 characters.'; end if;
  if (select count(*) from jv_student.chat_line where sender=u and sent>now()-interval '1 minute')>=50 then raise exception 'Wait a minute before sending more messages.'; end if;
  insert into jv_student.chat_line(connection_id,team_id,sender,body) values(d,t,u,btrim(message));
 elsif action is distinct from 'read' then raise exception 'Unknown action'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'body',l.body,'sent',l.sent,'mine',l.sender=u,'name',p.full_name) order by l.id),'[]')
 from (select * from jv_student.chat_line where (connection_id=d or team_id=t) and (older is null or id<older) order by id desc limit 60)l
 left join public.profiles p on p.user_id=l.sender);
end $$;
create function public.student_chat(room uuid default null,action text default 'list',message text default null,older bigint default null)
returns jsonb language sql security invoker set search_path='' as $$select jv_student.chat(room,action,message,older)$$;
revoke all on function public.profile_visibility(boolean),jv_student.visibility(boolean),public.student_chat(uuid,text,text,bigint),jv_student.chat(uuid,text,text,bigint) from public,anon;
grant execute on function public.profile_visibility(boolean),jv_student.visibility(boolean),public.student_chat(uuid,text,text,bigint),jv_student.chat(uuid,text,text,bigint) to authenticated;
notify pgrst,'reload schema';
