-- No row backfill. Public is the starting choice for new profiles only.
-- Editing a profile never changes visibility or overwrites historical graduation data.
alter table public.profiles alter column is_public set default true;

create or replace function public.save_student_profile(p_name text,p_college uuid,p_course text,
  p_year integer,p_gender text,p_phone text,p_headline text,p_instagram text,
  p_avatar text default null,p_public boolean default true)
returns void language plpgsql security invoker set search_path='' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign in to save your profile.'; end if;
  if not jv_student.valid_number(p_phone) then raise exception 'Enter a valid mobile number.'; end if;
  if p_college is null or length(trim(coalesce(p_name,''))) not between 2 and 120
    or length(trim(coalesce(p_course,''))) not between 1 and 180
    or coalesce(p_year,0) not between 1 and 6
    or coalesce(p_gender,'') not in ('Male','Female','Other','Non-binary','Prefer not to say')
    or length(trim(coalesce(p_headline,''))) not between 1 and 1000
    or cardinality(regexp_split_to_array(trim(p_headline),'\s+'))>60
    then raise exception 'Review your profile details before saving.'; end if;
  insert into public.profile_contacts(user_id,phone_number) values(owner_id,p_phone)
    on conflict (user_id) do update set phone_number=p_phone;
  insert into public.profiles(user_id,full_name,college_id,course,year_of_study,
                             gender,headline,instagram_handle,is_public,avatar_url)
    values(owner_id,trim(p_name),p_college,trim(p_course),p_year,p_gender,
           trim(p_headline),nullif(trim(p_instagram),''),coalesce(p_public,true),p_avatar)
    on conflict (user_id) do update set full_name=trim(p_name),college_id=p_college,
      course=trim(p_course),year_of_study=p_year,
      gender=p_gender,headline=trim(p_headline),instagram_handle=nullif(trim(p_instagram),''),
      avatar_url=coalesce(p_avatar,public.profiles.avatar_url);
end $$;
revoke all on function public.save_student_profile(text,uuid,text,integer,text,text,text,text,text,boolean) from public,anon;
grant execute on function public.save_student_profile(text,uuid,text,integer,text,text,text,text,text,boolean) to authenticated;

-- Cached clients using the prior form promised private creation. Keep that
-- promise until they reload, without requiring or recording the obsolete year.
create or replace function public.save_student_profile(p_name text,p_college uuid,p_course text,
  p_year integer,p_graduation integer,p_gender text,p_phone text,p_headline text,p_instagram text,
  p_avatar text default null)
returns void language sql security invoker set search_path='' as $$
  select public.save_student_profile(p_name,p_college,p_course,p_year,p_gender,
    p_phone,p_headline,p_instagram,p_avatar,false)
$$;
notify pgrst,'reload schema';
