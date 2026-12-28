import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const migration = name => readFileSync("supabase/migrations/" + name + ".sql","utf8");

test("Activity comes from real transitions, respects assessment eligibility and keeps read status private", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql as 'select current_setting(''test.uid'')::uuid';
      create function public.is_admin() returns boolean language sql as 'select false';
      create table student_connections(id uuid primary key,requester_user_id uuid,recipient_user_id uuid,status text);
      create table opportunities(id uuid primary key,title text,category text,status text,rounds jsonb);
      create table competition_registrations(id uuid primary key,competition_id uuid,participant_user_id uuid,status text,team_id uuid);
      create table competition_teams(id uuid,captain_user_id uuid,name text);
      create table competition_team_members(team_id uuid,user_id uuid);
      create table competition_team_join_requests(id uuid,team_id uuid,user_id uuid,status text);
      create table competition_round_entries(registration_id uuid,round_id text,status text,primary key(registration_id,round_id));
      create table profiles(user_id uuid, full_name text);
      create table internship_applications(id uuid,internship_id uuid,student_id uuid,status text,internship_title text);
    `);
    await db.exec(migration("006_notifications"));
    await db.exec(migration("029_assessments").split("-- Hosted scheduling")[0]);
    const sql = migration("20261228001919_student_activity_inbox") + "\n" + migration("20261228002029_optimize_inbox_lookups");
    await db.exec(sql);
    await db.exec(sql);
    const ids = "abcdef".split("").map(x=>x.repeat(8)+"-1111-4111-8111-111111111111");
    const [alice,bob,team,opp,entry,paper] = ids;
    await db.exec(`
      insert into auth.users values ('${alice}'),('${bob}');
      insert into opportunities values ('${opp}','Design sprint','competition','published','[{"id":"r1"}]');
      insert into competition_teams values ('${team}','${alice}','Ink');
      insert into competition_team_members values ('${team}','${alice}'),('${team}','${bob}');
      insert into competition_registrations values ('${entry}','${opp}','${alice}','incomplete','${team}');
      update competition_registrations set status='registered';
      update competition_registrations set status='registered';
      update opportunities set rounds='[{"id":"r1","state":"live","title":"Round one"}]';
      update opportunities set rounds=rounds;
      insert into competition_team_join_requests values(gen_random_uuid(),'${team}','${bob}','pending');
      update competition_team_join_requests set status='approved';
      update competition_teams set captain_user_id='${bob}';
      insert into competition_round_entries values ('${entry}','r1','submitted');
      update competition_round_entries set status='qualified';
      insert into internship_applications values(gen_random_uuid(),'${opp}','${alice}','submitted','Analyst');
      update internship_applications set status='shortlisted';
      update internship_applications set status='shortlisted';
      insert into internship_applications values(gen_random_uuid(),'${opp}','${bob}','rejected','Analyst');
      insert into jv_exam.paper(id,owner_id,opportunity,title,kind,opens,closes,duration,settings,questions,published)
        values ('${paper}','${alice}','${opp}','Talk','interview',now(),now()+interval '1 day',120,'{"invite":true}','[]',true);
      insert into jv_exam.attempt(paper,student,device,started,deadline,consent,sequence,current_q,switched)
        values ('${paper}','${alice}',gen_random_uuid(),now(),now()+interval '1 minute','y','[]','q1',now());
      update jv_exam.attempt set submitted=now();
      update jv_exam.paper set released=true;
      update jv_exam.attempt set resolution='Done';
      update internship_applications set status='selected' where student_id='${alice}';
      update competition_registrations set status='withdrawn';
    `);
    const rows=(await db.query('select user_id,type from student_notifications')).rows;
    const recipients=type=>rows.filter(row=>row.type===type).map(row=>row.user_id).sort();
    for(const type of ['incomplete','registered','round_live','round_submitted','round_qualified','withdrawn'])
      assert.deepEqual(recipients(type),[alice,bob],type);
    for(const type of ['team_request','application_shortlisted','application_selected','assessment_scheduled','assessment_submitted','assessment_results','appeal_resolved'])
      assert.deepEqual(recipients(type),[alice],type);
    for(const type of ['team_approved','team_captain']) assert.deepEqual(recipients(type),[bob],type);
    await db.exec(`set role authenticated; set test.uid='${alice}';`);
    assert.equal((await db.query("select count(*)::int n from student_notifications where user_id=$1",[bob])).rows[0].n,0);
    await assert.rejects(db.exec("update student_notifications set subject='changed'"));
    await assert.rejects(db.exec("insert into student_notifications(type) values ('registered')"));
    await db.exec('update student_notifications set read_at=now()');
    await assert.rejects(db.exec("update student_notifications set read_at=null"));
    await db.exec("reset role");
    assert.equal((await db.query("select count(*)::int n from student_notifications where user_id=$1 and read_at is not null",[bob])).rows[0].n,0);
  } finally { await db.close(); }
});
