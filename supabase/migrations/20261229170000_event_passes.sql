alter table public.events add column questions jsonb not null default '[]' check(jsonb_typeof(questions)='array' and jsonb_array_length(questions)<=16), add column reward text;
alter table public.student_notifications drop constraint student_notifications_type_check;
alter table public.student_notifications
  add constraint student_notifications_type_check check (type in (
    'connection_request','connection_accepted','registered','incomplete','withdrawn',
    'applied','application_under_review','application_shortlisted','application_selected',
    'application_rejected','application_withdrawn','team_request','team_invite','team_approved',
    'team_rejected','team_captain','round_live','round_submitted','round_qualified',
    'round_not_selected','round_completed','assessment_scheduled','assessment_submitted',
    'assessment_results','appeal_resolved','chat_message','event_pass'
  ));
create table public.event_passes(
 token uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id) on delete cascade,
 holder uuid not null references auth.users(id) on delete cascade, summary jsonb, attendee text not null, answers jsonb not null,
 issued timestamptz not null default now(),used timestamptz,unique(holder,event_id));
create index event_gate on public.event_passes(event_id);
alter table public.event_passes enable row level security;
revoke all on public.event_passes from public,anon,authenticated;
grant select on public.event_passes to authenticated;
create policy pass_read on public.event_passes for select to authenticated using(holder=(select auth.uid()) or (select public.is_admin()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('event-docs','event-docs',false,5242880,array['image/jpeg','image/png','application/pdf']);
create policy event_upload on storage.objects for insert to authenticated with check(bucket_id='event-docs' and split_part(name,'/',1)=auth.uid()::text);
create policy event_files on storage.objects for select to authenticated using(bucket_id='event-docs' and (split_part(name,'/',1)=auth.uid()::text or public.is_admin()));
create function jv_student.gate(ev uuid,person text,fields jsonb,scan uuid) returns text language plpgsql security definer set search_path='' as $$
declare e public.events; q jsonb; v text; a jsonb='[]'; u uuid=auth.uid(); result text; n int=0;
begin
 if u is null then raise exception 'Sign in first'; end if;
 if scan is not null then
  if public.is_admin() is not true then raise exception 'Admins only';end if;
  update public.event_passes p set used=now() from public.events x where p.token=scan and p.event_id=ev and x.id=ev and x.status in ('published','closed') and (x.ends_at is null or x.ends_at>now()) and p.used is null returning p.attendee into result;
  if found then return 'Admit · '||result;end if;
  if exists(select from public.event_passes where token=scan and event_id=ev and used is not null) then return 'Already used · Do not admit';end if;
  return 'Invalid, expired or wrong event';
 end if;
 select * into e from public.events where id=ev and status='published' for share;
 if not found or e.ends_at<=now() or e.registration_deadline<(now() at time zone 'Asia/Kolkata')::date then raise exception 'Registration closed';end if;
 if coalesce(length(trim(person)),0) not between 1 and 100 or jsonb_array_length(fields) is distinct from jsonb_array_length(e.questions) then raise exception 'Check your details and reload the form';end if;
 for q in select value from jsonb_array_elements(e.questions) loop
  v=trim(coalesce(fields->>n,''));n=n+1;
  if length(v)>1500 or (v='' and q->>'required'='true') then raise exception 'Check required answers';end if;
  if q->>'type'='file' and v<>'' and not exists(select from storage.objects where bucket_id='event-docs' and name=v and split_part(name,'/',1)=u::text and split_part(name,'/',2)=ev::text) then raise exception 'Upload missing';end if;
  a=a||jsonb_build_array(jsonb_build_object('label',q->>'label','type',q->>'type','value',v));
 end loop;
 insert into public.event_passes(event_id,holder,attendee,answers,summary) values(ev,u,trim(person),a,jsonb_build_object('title',e.title,'logo',coalesce(e.organization_logo_url,e.image_url),'venue',e.venue,'start',e.starts_at,'org',e.organizer)) on conflict do nothing;
 if found then insert into public.student_notifications(user_id,type,subject,destination) values(u,'event_pass',e.title,ev);end if;
 return 'Ready';
end $$;
create function public.event_gate(ev uuid,person text default null,fields jsonb default null,scan uuid default null) returns text language sql security invoker set search_path='' as $$select jv_student.gate(ev,person,fields,scan)$$;
revoke all on function public.event_gate(uuid,text,jsonb,uuid),jv_student.gate(uuid,text,jsonb,uuid) from public,anon;
grant execute on function public.event_gate(uuid,text,jsonb,uuid),jv_student.gate(uuid,text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
