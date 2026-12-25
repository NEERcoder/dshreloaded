import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("Only admins edit round results, only current participants read their own results", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create function auth.uid() returns int language sql as 'select current_setting(''app.student'')::int';
      grant usage on schema auth to authenticated;
      create function public.is_admin() returns boolean language sql as 'select auth.uid()=99';
      create table competition_registrations (id uuid primary key, participant_user_id int, team_id int, status text);
      create table competition_team_members (team_id int, user_id int);
      grant select on competition_registrations, competition_team_members to authenticated;
      insert into competition_registrations values
       ('11111111-1111-4111-8111-111111111111',1,null,'registered'),
       ('22222222-2222-4222-8222-222222222222',null,42,'registered'),
       ('33333333-3333-4333-8333-333333333333',1,null,'withdrawn');
      insert into competition_team_members values (42,2),(42,3);
    `);
    await db.exec(readFileSync(new URL("../supabase/migrations/028_competition_round_entries.sql", import.meta.url), "utf8"));
    const rows = async () => (await db.query("select status from competition_round_entries")).rows;
    await db.exec("set role anon");
    await assert.rejects(rows(), /permission denied/);
    await db.exec("set role authenticated; set app.student='99'");
    await db.exec("insert into competition_round_entries select id,'r1','registered' from competition_registrations");
    const upsert = "insert into competition_round_entries values ('22222222-2222-4222-8222-222222222222','r1','qualified') on conflict(registration_id,round_id) do update set registration_id=excluded.registration_id,round_id=excluded.round_id,status=excluded.status";
    await db.exec(upsert);
    assert.equal((await rows()).length,3);
    await db.exec("set app.student='1'");
    assert.deepEqual(await rows(),[{status:'registered'}]);
    await db.exec("update competition_round_entries set status='completed'");
    assert.deepEqual(await rows(),[{status:'registered'}]);
    await assert.rejects(db.exec(upsert), /row-level security/);
    await db.exec("set app.student='2'");
    assert.deepEqual(await rows(),[{status:'qualified'}]);
    await db.exec("set app.student='3'");
    assert.deepEqual(await rows(),[{status:'qualified'}]);
    await db.exec("set app.student='4'");
    assert.deepEqual(await rows(),[]);
  } finally { await db.close(); }
});
