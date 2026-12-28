-- Directory discovery is public only by explicit choice. Sensitive reads use
-- narrow functions in an unexposed schema, with the caller derived from auth.
create schema if not exists jv_student;
revoke all on schema jv_student from public, anon;
grant usage on schema jv_student to authenticated;

create or replace function jv_student.mine() returns setof public.profiles
language sql stable security definer set search_path = '' as $$
  select p.* from public.profiles p where auth.uid() is not null and p.user_id=auth.uid()
$$;
revoke all on function jv_student.mine() from public, anon;
grant execute on function jv_student.mine() to authenticated;

create or replace function public.get_own_profile() returns setof public.profiles
language sql stable security invoker set search_path = '' as $$
  select * from jv_student.mine()
$$;
revoke all on function public.get_own_profile() from public, anon;
grant execute on function public.get_own_profile() to authenticated;

-- Do not rely on an application projection to conceal gender.
revoke select on public.profiles from authenticated;
revoke select(gender,id,created_at,updated_at) on public.profiles from authenticated;
grant select(user_id,full_name,college_id,course,year_of_study,graduation_year,is_public,avatar_url,instagram_handle,headline) on public.profiles to authenticated;
alter table public.profiles alter column is_public set default false;
drop policy if exists "Teammates can read shared-team contacts" on public.profile_contacts;
drop policy if exists "Captains can read team contacts" on public.profile_contacts;

-- Both parties must actually be members now. An invitation or a past
-- registration is not a membership. The directory RLS remains unchanged.
create or replace function jv_student.peers(team uuid, ids uuid[])
returns table (user_id uuid, full_name text, college_id uuid, course text,
  year_of_study integer, graduation_year integer, avatar_url text, headline text,
  instagram_handle text, is_public boolean, college_name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id,p.full_name,p.college_id,p.course,p.year_of_study::integer,
    p.graduation_year::integer,p.avatar_url,p.headline,p.instagram_handle,p.is_public,c.name
  from public.profiles p left join public.colleges c on c.id=p.college_id
  where auth.uid() is not null and p.user_id=any(ids[1:200])
    and exists (
      select 1 from public.competition_team_members me
      join public.competition_team_members other on other.team_id=me.team_id
      join public.competition_teams t on t.id=me.team_id
      where me.user_id=auth.uid() and other.user_id=p.user_id and t.status='active'
        and (team is null or t.id=team)
    )
$$;
revoke all on function jv_student.peers(uuid,uuid[]) from public, anon;
grant execute on function jv_student.peers(uuid,uuid[]) to authenticated;

create or replace function public.get_team_student_profile(p_user_id uuid)
returns table (user_id uuid, full_name text, college_id uuid, course text,
  year_of_study integer, graduation_year integer, avatar_url text, headline text,
  instagram_handle text, is_public boolean, college_name text)
language sql stable security invoker set search_path = '' as $$
  select * from jv_student.peers(null,array[p_user_id])
$$;
revoke all on function public.get_team_student_profile(uuid) from public, anon;
grant execute on function public.get_team_student_profile(uuid) to authenticated;

-- Preserve the signature for clients with a cached bundle, never send a number.
create or replace function public.get_team_member_profiles(p_team_id uuid,p_user_ids uuid[])
returns table(user_id uuid,full_name text,college_id uuid,course text,instagram_handle text,phone_number text)
language sql stable security invoker set search_path = '' as $$
  select p.user_id,p.full_name,p.college_id,p.course,p.instagram_handle,null::text
  from jv_student.peers(p_team_id,p_user_ids) p where p_team_id is not null
$$;
revoke all on function public.get_team_member_profiles(uuid,uuid[]) from public, anon;
grant execute on function public.get_team_member_profiles(uuid,uuid[]) to authenticated;

create or replace function jv_student.valid_number(n text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(n ~ '^\+[1-9][0-9]{7,14}$' and (n not like '+91%' or n ~ '^\+91[6-9][0-9]{9}$'),false)
$$;
revoke all on function jv_student.valid_number(text) from public,anon;
grant execute on function jv_student.valid_number(text) to authenticated;

-- Save all details in one transaction. An existing visibility choice survives
-- retries and profile edits. RLS still enforces ownership on both writes.
create or replace function public.save_student_profile(p_name text,p_college uuid,p_course text,
  p_year integer,p_graduation integer,p_gender text,p_phone text,p_headline text,p_instagram text,
  p_avatar text default null)
returns void language plpgsql security invoker set search_path='' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign in to save your profile.'; end if;
  if not jv_student.valid_number(p_phone) then raise exception 'Enter a valid mobile number.'; end if;
  if p_college is null or length(trim(coalesce(p_name,''))) not between 2 and 120
    or length(trim(coalesce(p_course,''))) not between 1 and 180
    or coalesce(p_year,0) not between 1 and 6 or coalesce(p_graduation,0) not between 2026 and 2040
    or coalesce(p_gender,'') not in ('Male','Female','Other','Non-binary','Prefer not to say')
    or length(trim(coalesce(p_headline,''))) not between 1 and 1000
    or cardinality(regexp_split_to_array(trim(p_headline),'\s+'))>60
    then raise exception 'Review your profile details before saving.'; end if;
  insert into public.profile_contacts(user_id,phone_number) values(owner_id,p_phone)
    on conflict (user_id) do update set phone_number=p_phone;
  insert into public.profiles(user_id,full_name,college_id,course,year_of_study,graduation_year,
                             gender,headline,instagram_handle,is_public,avatar_url)
    values(owner_id,trim(p_name),p_college,trim(p_course),p_year,p_graduation,p_gender,
           trim(p_headline),nullif(trim(p_instagram),''),false,p_avatar)
    on conflict (user_id) do update set full_name=trim(p_name),college_id=p_college,
      course=trim(p_course),year_of_study=p_year,graduation_year=p_graduation,
      gender=p_gender,headline=trim(p_headline),instagram_handle=nullif(trim(p_instagram),''),
      avatar_url=coalesce(p_avatar,public.profiles.avatar_url);
end $$;
revoke all on function public.save_student_profile(text,uuid,text,integer,integer,text,text,text,text,text) from public,anon;
grant execute on function public.save_student_profile(text,uuid,text,integer,integer,text,text,text,text,text) to authenticated;

-- New student inserts cannot skip the required contact using a direct API
-- write. Unrelated updates and pre-existing profiles remain available.
create or replace function jv_student.require_number() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user='authenticated' then
    if tg_table_name='profiles' then
      if not exists(select 1 from public.profile_contacts c where c.user_id=new.user_id
        and jv_student.valid_number(c.phone_number)) then raise exception 'Enter a valid mobile number.'; end if;
    elsif not jv_student.valid_number(new.phone_number) then
      raise exception 'Enter a valid mobile number.';
    end if;
  end if;
  return new;
end $$;
revoke all on function jv_student.require_number() from public, anon;
create trigger require_student_number before insert or update of full_name,college_id,course,year_of_study,graduation_year,gender
on public.profiles for each row execute function jv_student.require_number();
create trigger validate_student_number before insert or update of phone_number
on public.profile_contacts for each row execute function jv_student.require_number();
notify pgrst,'reload schema';
