-- tests/two_account_rls_test.sql
-- MANUAL SECURITY TEST for STAGING. Runs inside one transaction that ROLLS BACK, leaving no data.
-- It impersonates real users by setting the JWT claims PostgREST would set.
--
-- BEFORE RUNNING replace the three UUIDs below:
--   student A, student B : two real auth.users that each have a public.profiles row;
--   admin                : a real user present in public.admin_users.
-- The test creates its own internships and resumes (rolled back). Read the Messages panel:
-- every line should be NOTICE 'PASS …'; any exception means a failure.
--
-- This staging test is the only database-level verification in this bundle.
-- Client-side/static checks do not prove RLS or RPC authorization.

begin;
do $$
declare
  a uuid := '00000000-0000-0000-0000-00000000000a';   -- REPLACE: student A
  b uuid := '00000000-0000-0000-0000-00000000000b';   -- REPLACE: student B
  adm uuid := '00000000-0000-0000-0000-0000000000ad'; -- REPLACE: admin (in admin_users)
  ext uuid; jav uuid; a_res uuid; b_res uuid; app jsonb; app2 jsonb; n int; qid uuid; qs jsonb;
begin
  -- setup as the owner role (bypasses RLS)
  insert into public.opportunities(title, organization, category, description, status, application_url, application_mode)
    values ('TEST external', 'T', 'internship', 'd', 'published', 'https://example.com/apply', 'external') returning id into ext;
  insert into public.opportunities(title, organization, category, description, status, application_mode)
    values ('TEST javlin', 'T', 'internship', 'd', 'published', 'javlin') returning id into jav;

  -- admin saves questions
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  qs := public.admin_replace_internship_questions(jav, '[{"type":"short_text","text":"Original question","required":true}]'::jsonb);
  qid := (qs -> 0 ->> 'id')::uuid;
  raise notice 'PASS admin can save questions';

  -- student A: resume + submit
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.student_resumes(user_id, title, kind, template, content)
    values (a, 'A cv', 'builder', 'minimal', '{"basics":{"fullName":"A"}}') returning id into a_res;
  begin perform public.admin_replace_internship_questions(jav, '[]'); raise exception 'FAIL student configured questions';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS student cannot configure questions'; end;
  begin perform public.submit_internship_application(ext, a_res, '{}', false, gen_random_uuid()); raise exception 'FAIL external-mode accepted an application';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS external-mode internship refuses applications (%)', sqlerrm; end;
  app := public.submit_internship_application(jav, a_res, json_build_object(qid::text, 'My answer')::jsonb, false, gen_random_uuid());
  if app ->> 'result' <> 'created' then raise exception 'FAIL submit did not create'; end if;
  app2 := public.submit_internship_application(jav, a_res, json_build_object(qid::text, 'Again')::jsonb, false, gen_random_uuid());
  if app2 ->> 'result' <> 'already_applied' then raise exception 'FAIL duplicate not prevented'; end if;
  raise notice 'PASS A submitted; duplicate prevented';

  -- A edits resume + admin edits question; snapshot must not change
  update public.student_resumes set content = '{"basics":{"fullName":"CHANGED"}}' where id = a_res;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_replace_internship_questions(jav, '[{"type":"short_text","text":"Edited question"}]'::jsonb);
  select count(*) into n from public.internship_applications
    where id = (app ->> 'applicationId')::uuid
      and resume_snapshot -> 'content' -> 'basics' ->> 'fullName' = 'A'
      and qa_snapshot -> 0 ->> 'text' = 'Original question';
  if n <> 1 then raise exception 'FAIL snapshot changed'; end if;
  raise notice 'PASS snapshot unchanged after resume and question edits';

  -- student B cannot see A's application / cannot use A's resume
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.internship_applications where id = (app ->> 'applicationId')::uuid;
  if n <> 0 then raise exception 'FAIL B can read A application'; end if;
  begin perform public.submit_internship_application(jav, a_res, '{}', false, gen_random_uuid()); raise exception 'FAIL B used A resume';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS B cannot read A application or use A resume'; end;

  -- direct writes denied
  begin update public.internship_applications set status = 'selected' where id = (app ->> 'applicationId')::uuid; raise exception 'FAIL student updated status';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS student cannot update applications'; end;
  begin perform public.admin_set_application_status((app ->> 'applicationId')::uuid, 'selected', null); raise exception 'FAIL student changed status via admin rpc';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS non-admin cannot call admin status function'; end;
  begin perform public.admin_internship_application_stats(); raise exception 'FAIL non-admin stats';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS non-admin cannot read stats/list/export'; end;
  begin perform public.admin_export_internship_applications(jav, null, null, 10); raise exception 'FAIL non-admin export';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- admin: status + export
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_application_status((app ->> 'applicationId')::uuid, 'shortlisted', 'test');
  if jsonb_array_length(public.admin_export_internship_applications(jav, null, null, 10)) <> 1 then raise exception 'FAIL admin export'; end if;
  raise notice 'PASS admin can change status and export';
  begin update public.internship_applications set qa_snapshot = '[]' where id = (app ->> 'applicationId')::uuid; raise exception 'FAIL admin rewrote snapshot';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS even an admin cannot rewrite a snapshot'; end;

  -- anonymous
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  set local role anon;
  begin perform 1 from public.internship_applications limit 1; raise exception 'FAIL anon read applications';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'PASS anon has no access'; end;
  reset role;
end $$;
rollback;
