import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const migration = name => readFileSync("supabase/migrations/" + name + ".sql","utf8");

test("Competition consent, recruitment, locks and rounds", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema jv_student;
      grant usage on schema auth,jv_student to authenticated;
      create table auth.users(id uuid primary key,email text);
      create function auth.uid() returns uuid language sql as 'select current_setting(''test.uid'')::uuid';
      create function public.is_admin() returns boolean language sql as 'select auth.uid()::text like ''aa%''';
      create table student_connections(id uuid primary key,requester_user_id uuid,recipient_user_id uuid,status text);
      create table opportunities(id uuid primary key,title text,category text,status text,rounds jsonb,min_team_size int,max_team_size int,team_formation_enabled boolean default true);
      create table colleges(id uuid primary key,slug text,name text);
      create table profiles(user_id uuid,full_name text,college_id uuid,course text,year_of_study int,headline text,instagram_handle text,is_public boolean default false,avatar_url text);
      create table profile_contacts(user_id uuid,phone_number text);
      create table student_notifications(user_id uuid,type text,subject text,destination uuid,actor_user_id uuid,created_at timestamptz default now(),unique(user_id,destination,type));
      create function competition_registration_open(uuid) returns boolean language sql as 'select true';
      create table competition_registrations(id uuid primary key default gen_random_uuid(),competition_id uuid,participant_user_id uuid,status text check(status in ('registered','withdrawn')),team_id uuid,roster_snapshot jsonb,registration_type text,registered_at timestamptz default now(),updated_at timestamptz default now(),constraint competition_registrations_solo_unique unique(competition_id,participant_user_id));
      create unique index team_reg on competition_registrations(team_id) where team_id is not null;
      create table competition_teams(id uuid primary key default gen_random_uuid(),competition_id uuid,captain_user_id uuid,name text,status text,invite_code text default '123',created_at timestamptz default now());
      create table competition_team_members(team_id uuid,user_id uuid,role text,joined_at timestamptz default now(),unique(team_id,user_id));
      create table competition_team_join_requests(id uuid default gen_random_uuid(),team_id uuid,user_id uuid,status text,created_at timestamptz default now());
      grant select on competition_registrations,competition_team_members to authenticated;
      create table internship_applications(id uuid,internship_id uuid,student_id uuid,status text,internship_title text);
    `);
    await db.exec(migration('028_competition_round_entries'));
    await db.exec(migration('029_assessments').split('-- Hosted scheduling')[0]);
    await db.exec(migration('032_competition_progress'));
    await db.exec('create trigger membership before insert or delete or update on competition_team_members for each row execute function guard_competition_team_membership()');
    await db.exec(migration("20261228231500_competition_journey"));
    const [admin,captain,peer,guest,opp]=Array.from("abcde",x=>x.repeat(8)+"-1111-4111-8111-111111111111");
    const as=u=>db.exec("set role authenticated;set test.uid='"+u+"'");
    const one=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
    const room=(op,t=null,v=null)=>one("select competition_room($1,$2,$3,$4)",[opp,op,t,v]);
    const consent=()=>room("consent",null,"organizer-v1");
    const action=async()=> (await one("select competition_actions()"))[opp];
    for(const id of [admin,captain,peer,guest]){
      await db.query("insert into auth.users values($1,'private@example.org')",[id]);
      await db.query("insert into profiles(user_id,full_name) values($1,'Student')",[id]);
    }
    await db.query(`insert into opportunities values($1,'Quiz','competition','published','[{"id":"one","phase":"live"},{"id":"two","phase":"live"}]',2,2,true)`,[opp]);
    for (const round of ['one','two']) await db.query(`insert into jv_exam.paper(owner_id,opportunity,round_id,title,kind,opens,closes,duration,settings,questions,published)
      values($1,$2,$3,'Test','quiz',now()-interval '1 day',now()+interval '1 day',60,'{"invite":true}','[]',true)`,[admin,opp,round]);
    await as(captain);
    await assert.rejects(room('create',null,'Jays'),/registration/);
    await consent();
    await room('create',null,'Jays');
    assert.equal((await action()).missing,1);
    const team=await one('select team_id from competition_registrations');
    await as(peer);
    assert.equal((await room('browse')).teams.length,0);
    await consent();
    await room('seek',null,'yes');
    const open=(await room('browse')).teams[0];
    assert.equal(open.members[0].userId,captain);
    assert.doesNotMatch(JSON.stringify(open),/email|phone|invite_code/);
    await as(captain);
    assert.equal((await room('browse')).candidates[0].userId,peer);
    await room('invite',peer);
    await as(guest);
    await consent();
    await assert.rejects(room('accept',team),/invitation/);
    await as(peer);
    assert.equal((await room('browse')).teams[0].invited,true);
    await room('accept',team);
    assert.equal((await action()).round,1);
    assert.equal((await action()).paper,null);
    await as(captain);
    assert.equal((await room('read')).invites[0].status,'Joined');
    const paper=(await action()).paper;
    assert.ok(paper);
    const reg=await one('select id from competition_registrations');
    const decide=choice=>one("select decide_competition_round($1,'one',$2)",[reg,choice]);
    await as(admin);
    await assert.rejects(decide("qualified"),/submit/);
    await assert.rejects(db.exec("update competition_round_entries set status='qualified'"),/permission denied/);
    await db.exec('reset role');
    for(const q of ["delete from competition_team_members","delete from competition_teams","update competition_teams set status='closed'","update competition_registrations set status='withdrawn'"])
      await assert.rejects(db.exec(q),/Team locked/);
    await db.query(`insert into jv_exam.attempt(paper,student,registration,device,started,deadline,consent,sequence,current_q,switched)
        values($1,$2,$3,gen_random_uuid(),now(),now()+interval '1 minute','y','[]','q1',now())`,[paper,captain,reg]);
    await db.exec("update jv_exam.attempt set submitted=now()");
    await as(captain);
    assert.equal((await action()).result,'submitted');
    assert.equal((await action()).round,null);
    await assert.rejects(decide("qualified"),/administrator/);
    await as(admin);
    await decide("qualified");
    await as(captain);
    assert.equal((await action()).round,2);
    await as(peer);
    assert.equal((await action()).result,'qualified');
    await as(admin);
    await decide("not_selected");
    for(const u of [captain,peer]){
      await as(u);
      assert.equal((await action()).result,'not_selected');
      assert.equal((await action()).round,null);
    }
    await as(guest);
    assert.equal(await action(),undefined);
    assert.equal((await room('browse')).teams.length,0);
  } finally {await db.close();}
});
