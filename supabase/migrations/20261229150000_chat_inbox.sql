alter table public.student_notifications drop constraint if exists student_notifications_type_check,
  add constraint student_notifications_type_check check (type in (
    'connection_request','connection_accepted','registered','incomplete','withdrawn',
    'applied','application_under_review','application_shortlisted','application_selected',
    'application_rejected','application_withdrawn','team_request','team_invite','team_approved',
    'team_rejected','team_captain','round_live','round_submitted','round_qualified',
    'round_not_selected','round_completed','assessment_scheduled','assessment_submitted',
    'assessment_results','appeal_resolved','chat_message'
  ));


alter table jv_student.chat_line add column event text check(event in ('left','joined'));
alter table public.student_notifications add column chat_id bigint references jv_student.chat_line(id) on delete cascade;
create index chat_delivery on public.student_notifications(chat_id) where chat_id is not null;
create index chat_receipts on public.student_notifications(user_id,destination,chat_id) where type='chat_message' and read_at is null;
create table jv_student.chat_seen(student uuid references auth.users on delete cascade, room uuid, last_id bigint not null,primary key(student,room));
revoke all on jv_student.chat_seen from public,anon,authenticated;
create or replace function jv_student.rooms(u uuid) returns table(id uuid,kind text,title text,subtitle text,photo text,peer uuid)
language sql stable security definer set search_path='' as $$
 select s.id,'direct',p.full_name,case when p.is_public then c.name end,case when p.is_public then p.avatar_url end,p.user_id from public.student_connections s
 join public.profiles p on p.user_id=case when s.requester_user_id=u then s.recipient_user_id else s.requester_user_id end
 left join public.colleges c on c.id=p.college_id
 where s.status='accepted' and u in (s.requester_user_id,s.recipient_user_id)
 union all
 select t.id,'team',t.name,o.title,null::text,null::uuid from public.competition_teams t
 join public.competition_team_members m on m.team_id=t.id and m.user_id=u
 join public.competition_registrations r on r.team_id=t.id and r.status='registered'
 join public.opportunities o on o.id=t.competition_id
 where t.status='active' and o.status='published' and not jv_student.finished(o.status,o.rounds)
 and not exists(select from jv_student.chat_exit e where e.student=u and e.team_id=t.id)
$$;
revoke all on function jv_student.rooms(uuid) from public,anon,authenticated;


create function jv_student.chat_alert() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.event is not null then return new; end if;
 insert into public.student_notifications(user_id,type,subject,destination,actor_user_id,chat_id)
 select recipient,'chat_message',label,coalesce(new.team_id,new.connection_id),new.sender,new.id from (
  select case when requester_user_id=new.sender then recipient_user_id else requester_user_id end recipient,null::text label
   from public.student_connections where id=new.connection_id and status='accepted'
  union all
  select m.user_id,t.name from public.competition_team_members m join public.competition_teams t on t.id=m.team_id
   where m.team_id=new.team_id and m.user_id<>new.sender
   and not exists(select from jv_student.chat_exit e where e.team_id=m.team_id and e.student=m.user_id)
 ) recipients where recipient<>new.sender;
 return new;
end $$;
revoke all on function jv_student.chat_alert() from public,anon,authenticated;
create trigger chat_alert after insert on jv_student.chat_line for each row execute function jv_student.chat_alert();

create or replace function jv_student.chat(room uuid,action text,message text,older bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k text; d uuid; t uuid; high bigint;
begin
 if u is null then raise exception 'Sign in to message'; end if;
 if action='shared' then
  return (select to_jsonb(r.id) from jv_student.rooms(u) r
   join public.competition_team_members m on m.team_id=r.id and m.user_id=room
   where r.kind='team' and not exists(select from jv_student.chat_exit e where e.team_id=r.id and e.student=room)
   order by r.title limit 1);
 end if;
 if action='unread' then
  return (select to_jsonb(count(*)) from jv_student.rooms(u) r
   left join jv_student.chat_seen s on s.student=u and s.room=r.id
   join jv_student.chat_line l on (l.team_id=r.id or l.connection_id=r.id)
    and l.sender<>u and l.event is null and l.id>coalesce(s.last_id,0));
 end if;
 if action='list' then
  return (select coalesce(jsonb_agg(info order by latest desc nulls last,title),'[]') from (
   select to_jsonb(r)||jsonb_build_object('latest',l.id,'preview',left(l.body,72),'mine',l.sender=u,'unread',
    (select count(*) from jv_student.chat_line a where (a.connection_id=r.id or a.team_id=r.id)
     and a.sender<>u and a.event is null and a.id>coalesce(s.last_id,0))) info,l.id latest,r.title
   from jv_student.rooms(u) r left join jv_student.chat_seen s on s.student=u and s.room=r.id
   left join lateral (select * from jv_student.chat_line a where
    a.connection_id=r.id or a.team_id=r.id order by a.id desc limit 1)l on true
   union all
   select jsonb_build_object('id',x.id,'title',x.name,'kind','team','subtitle',x.title,'left',true),null,x.name
    from (select t.id,t.name,o.title from public.competition_teams t
 join public.competition_team_members m on m.team_id=t.id and m.user_id=u
 join public.competition_registrations r on r.team_id=t.id and r.status='registered'
 join public.opportunities o on o.id=t.competition_id
 where t.status='active' and o.status='published' and not jv_student.finished(o.status,o.rounds)
) x join jv_student.chat_exit e on e.team_id=x.id and e.student=u
  ) items);
 end if;
 if action in ('send','leave','rejoin') then
  perform pg_advisory_xact_lock(hashtextextended(u::text,91));
  perform pg_advisory_xact_lock(hashtextextended(room::text,92));
  perform 1 from public.opportunities o join public.competition_teams a on a.competition_id=o.id where a.id=room for share of o;
  perform 1 from public.student_connections where id=room for share;
  if (select count(*) from jv_student.chat_line where sender=u and sent>now()-interval '1 minute')>=50 then raise exception 'Wait a minute before sending more messages.'; end if;
 end if;
 if action='rejoin' then
  delete from jv_student.chat_exit e where e.team_id=room and e.student=u;
  if not found then raise exception 'No chat to rejoin'; end if;
 end if;
 select kind into k from jv_student.rooms(u) where id=room;
 if not found then raise exception 'This conversation is no longer available.'; end if;
 if k='team' then t:=room; else d:=room; end if;
 if action='members' and t is not null then
  return (select coalesce(jsonb_agg(jsonb_build_object('sender',m.user_id,'name',p.full_name,'photo',p.avatar_url,'public',p.is_public)
    order by p.full_name),'[]') from public.competition_team_members m join public.profiles p on p.user_id=m.user_id
    where m.team_id=t and not exists(select from jv_student.chat_exit e where e.team_id=t and e.student=m.user_id));
 end if;
 if action in ('leave','rejoin','seen') then
  if action='seen' then
   select id into high from jv_student.chat_line where (team_id=t or connection_id=d) and id=older;
   if high is null then raise exception 'Unknown message'; end if;
  else
   if t is null then raise exception 'Team chats only'; end if;
   if action='leave' then insert into jv_student.chat_exit values(t,u); end if;
   insert into jv_student.chat_line(team_id,sender,body,event) values(t,u,
    left(coalesce((select full_name from public.profiles where user_id=u),'A teammate'),180)||
    case when action='leave' then ' left the chat' else ' rejoined the chat' end,
    case when action='leave' then 'left' else 'joined' end) returning id into high;
  end if;
  insert into jv_student.chat_seen values(u,room,high) on conflict on constraint chat_seen_pkey do update set last_id=greatest(chat_seen.last_id,excluded.last_id);
  update public.student_notifications set read_at=now() where type='chat_message' and user_id=u and destination=room and read_at is null and chat_id<=high;
  return 'true';
 elsif action='send' then
  if message is null or message !~ '[^[:space:]]' or length(message)>1200 then raise exception 'Enter up to 1,200 characters.'; end if;
  insert into jv_student.chat_line(connection_id,team_id,sender,body) values(d,t,u,btrim(message));
 elsif action is distinct from 'read' then raise exception 'Unknown action'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'body',l.body,'sent',l.sent,'mine',l.sender=u,'name',p.full_name,
  'event',l.event,'sender',l.sender,'public',p.is_public,'photo',case when t is not null or p.is_public then p.avatar_url end) order by l.id),'[]')
 from (select * from jv_student.chat_line where (connection_id=d or team_id=t) and (older is null or id<older) order by id desc limit 60)l
 left join public.profiles p on p.user_id=l.sender);
end $$;
notify pgrst,'reload schema';
