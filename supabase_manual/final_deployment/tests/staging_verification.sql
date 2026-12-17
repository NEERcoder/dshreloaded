-- tests/staging_verification.sql
-- READ-ONLY. Run after 034–038 on STAGING. Every row of the first query should say OK.
-- Nothing here modifies data.

select 'application_mode column' as check,
       case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='opportunities' and column_name='application_mode') then 'OK' else 'MISSING' end as result
union all select 'every internship has a valid mode',
       case when not exists (select 1 from public.opportunities where application_mode not in ('external','javlin')) then 'OK' else 'BAD VALUES' end
union all select 'RLS enabled on ' || c.relname, case when c.relrowsecurity then 'OK' else 'RLS OFF' end
  from pg_class c where c.oid in ('public.internship_questions'::regclass,'public.internship_applications'::regclass,'public.internship_application_status_history'::regclass)
union all select 'anon has no table privileges on new tables',
       case when not exists (select 1 from information_schema.role_table_grants where table_schema='public' and grantee='anon'
            and table_name in ('internship_questions','internship_applications','internship_application_status_history')) then 'OK' else 'ANON HAS ACCESS' end
union all select 'authenticated can only SELECT on new tables',
       case when not exists (select 1 from information_schema.role_table_grants where table_schema='public' and grantee='authenticated'
            and table_name in ('internship_questions','internship_applications','internship_application_status_history') and privilege_type <> 'SELECT') then 'OK' else 'WRITE GRANT PRESENT' end
union all select 'one-active-application unique index',
       case when exists (select 1 from pg_indexes where indexname='internship_applications_one_active') then 'OK' else 'MISSING' end
union all select 'immutability trigger present',
       case when exists (select 1 from pg_trigger where tgname='internship_applications_guard_trg') then 'OK' else 'MISSING' end;

-- Informational: how many internships use each mode (right after migration, all should be 'external').
select application_mode, count(*) from public.opportunities where category = 'internship' group by 1;

-- Functions: anon must NOT be able to execute any of them (expect 0 rows).
select p.proname as callable_by_anon
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname='public'
  and p.proname in ('submit_internship_application','withdraw_internship_application','get_internship_application_form',
                    'admin_replace_internship_questions','admin_set_application_status','admin_internship_application_stats',
                    'admin_list_internship_applications','admin_export_internship_applications')
  and has_function_privilege('anon', p.oid, 'execute');

-- Policies (expect: applications 2 select; history 1 select; questions 1 select):
select tablename, policyname, cmd from pg_policies
 where schemaname='public' and tablename in ('internship_questions','internship_applications','internship_application_status_history')
 order by tablename, policyname;
