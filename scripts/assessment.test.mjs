import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
test("Assessment permissions, marking, timers, switching, appeals and release", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;
 create function auth.uid() returns uuid language sql as 'select current_setting(''test.uid'')::uuid';
 create function public.is_admin() returns boolean language sql as 'select auth.uid()::text like ''aa%''';
 create table opportunities(id uuid primary key,title text,category text,status text,rounds jsonb);
 create table competition_registrations(id uuid primary key,competition_id uuid,participant_user_id uuid,status text,team_id uuid);
 create table competition_teams(id uuid,captain_user_id uuid);
 create table competition_round_entries(registration_id uuid,round_id text,status text,primary key(registration_id,round_id));
 create table admin_users(user_id uuid, role text);
 create table profiles(user_id uuid, full_name text);
 create table internship_applications(id uuid,internship_id uuid,student_id uuid,status text);`);
    await db.exec(
      readFileSync("supabase/migrations/029_assessments.sql", "utf8").split(
        "-- Hosted scheduling",
      )[0],
    );
    const id = (c) => c.repeat(8) + "-1111-4111-8111-111111111111";
    const u = id("b"),
      admin = id("a"),
      student = id("e"),
      opp = id("c"),
      device = id("d"),
      q = id("f");
    const as = async (uid) =>
      db.exec("set role authenticated;set test.uid='" + uid + "'");
    const call = async (op, data = {}, fn = "student") =>
      (
        await db.query("select public.assessment_" + fn + "($1,$2) as result", [
          op,
          JSON.stringify(data),
        ])
      ).rows[0].result;
    const manage = (op, d) => call(op, d, "admin");
    await db.exec(`insert into opportunities values('${opp}','Title','competition','published','[{"id":"r1"}]');
 insert into competition_registrations values(gen_random_uuid(),'${opp}','${u}','registered',null);
 insert into competition_teams values('${opp}','${student}');
 insert into competition_registrations values(gen_random_uuid(),'${opp}',null,'registered','${opp}');`);
    await as(admin);
    const draft = {
      kind: "quiz",
      title: "First",
      duration: 300,
      opens: "2020-01-01",
      closes: "2099-01-01",
      round_id: "r1",
      opportunity: opp,
      published: true,
      settings: {
        photos: 0,
        audio: 0,
        extra: 0,
        rule: "score",
        cutoff: 1,
        scores: true,
        ranking: true,
      },
      questions: [
        {
          id: q,
          text: "Q1",
          type: "single",
          key: "1",
          options: ["A", "B"],
          points: 2,
          penalty: 1,
          seconds: 30,
        },
        {
          id: opp,
          text: "Q2",
          type: "blank",
          key: "Java",
          points: 1,
          penalty: 0,
          seconds: 0,
        },
      ],
    };
    const { id: paper } = await manage("save", draft);
    const arg = { id: paper, device, consent: "adult-monitoring-v1" };
    await assert.rejects(manage("save", { ...draft, id: paper }), /locked/);
    await as(id("0"));
    await assert.rejects(call("start", arg), /eligible/);
    await as(u);
    await assert.rejects(manage("get", arg), /Admin/);
    await assert.rejects(
      db.query("select * from jv_exam.paper"),
      /permission denied/,
    );
    await assert.rejects(call("view", arg, "media"), /permission denied/);
    const a = await call("start", arg);
    assert(
      !JSON.stringify(a).includes("Java") &&
        !JSON.stringify(a).includes('"key"'),
    );
    await assert.rejects(call("start", { ...arg, device: admin }), /browser/);
    assert.equal((await call("start", arg)).deadline, a.deadline);
    let v = await call("move", {
      ...arg,
      current: q,
      rev: 0,
      answer: "1",
      target: opp,
    });
    await assert.rejects(
      call("save", { ...arg, current: q, rev: 0, answer: "0" }),
      /updated/,
    );
    v = await call("move", {
      ...arg,
      current: opp,
      rev: v.rev,
      answer: "java",
      target: q,
    });
    await db.exec(
      "reset role; update jv_exam.attempt set switched=now()-interval '40 seconds'",
    );
    await as(u);
    v = await call("save", { ...arg, current: q, rev: v.rev, answer: "0" });
    assert.equal(v.saved, "1");
    assert.equal((await call("event", { ...arg, event: "away" })).strikes, 1);
    assert.equal((await call("event", { ...arg, event: "away" })).strikes, 1);
    await db.exec(
      "reset role; update jv_exam.attempt set last_strike=now()-interval '10 seconds'",
    );
    await as(u);
    const final = await call("event", { ...arg, event: "away" });
    assert.equal(final.reason, "rule");
    assert(!("score" in final));
    await call("appeal", { ...arg, appeal: "Phone call" });
    await as(student);
    await call("start", arg);
    await db.exec(
      "reset role;update jv_exam.attempt set deadline=now() where submitted is null; select jv_exam.maintenance();update jv_exam.paper set closes=now()-interval '1 second'",
    );
    await as(student);
    assert.equal((await call("read", arg)).reason, "time");
    await as(admin);
    await assert.rejects(manage("release", arg), /review/);
    await manage("grade", {
      ...arg,
      attempt: a.attempt,
      marks: {},
      decision: "qualified",
      resolution: "Accepted",
    });
    await manage("release", arg);
    await as(u);
    assert.equal((await call("read", arg)).score, 3);
    // Internship screening uses the applicant, never an arbitrary supplied student ID.
    const internship = id("9");
    await db.exec(`reset role;insert into opportunities values('${internship}','First interview','internship','published','[]');
 insert into internship_applications values(gen_random_uuid(),'${internship}','${u}','shortlisted');
 update jv_exam.runtime set ready=now()`);
    await as(admin);
    const { id: interview } = await manage("save", {
      ...draft,
      kind: "interview",
      opportunity: internship,
      settings: { ...draft.settings, invite: true },
      questions: draft.questions.map((row) => ({
        ...row,
        key: "",
        type: "video",
        seconds: 33,
      })),
    });
    const enter = { ...arg, id: interview };
    await as(student);
    await assert.rejects(call("start", enter), /eligible/);
    await as(u);
    const live = await call("start", enter);
    assert.equal(live.questions.length, 1);
    await assert.rejects(
      call("move", { ...enter, current: q, target: opp, rev: 0 }),
      /recorded answer/,
    );
    await assert.rejects(
      call("submit", { ...enter, current: q, rev: 0 }),
      /clips/,
    );
    const media = {
      user: u,
      device,
      slot: "video-0",
      mime: "video/webm",
      attempt: live.attempt,
    };
    await db.exec(
      "reset role;update jv_exam.attempt set switched=now()-interval '5 seconds' where submitted is null",
    );
    await assert.rejects(
      call("reserve", { ...media, user: student }, "media"),
      /session/,
    );
    await call("reserve", media, "media");
    await call("complete", { ...media, file: "test" }, "media");
    await as(u);
    const moved = await call("move", {
      ...enter,
      current: q,
      target: opp,
      rev: 0,
    });
    assert.equal(moved.questions[0].id, opp);
    // Apply the recovery migration over real legacy rows, twice to test reruns.
    await db.exec("reset role");
    const apply = name => db.exec(readFileSync("supabase/migrations/"+name+".sql","utf8"));
    await apply("030_assessment_media_readiness");
    await apply("031_assessment_media_allowed_json");
    const migrate = () => apply("20261231090000_assessment_upload_recovery");
    await migrate();
    await migrate();
    const video = {...media, slot:"video-1", bytes:1024};
    const upload = (op, fields={}) => call(op,{...video,...fields},"media");
    const file = "sample-Drive_id";
    await as(u);
    await assert.rejects(upload("reserve_v2"), /permission denied/);
    await db.exec("set role anon");
    await assert.rejects(upload("complete_v2",{file}),/permission denied/);
    await db.exec("reset role; update jv_exam.attempt set switched=now()-interval '5 seconds' where submitted is null");
    const token=(await db.query("select cron_key from jv_exam.runtime")).rows[0].cron_key;
    await db.exec("set role service_role");
    assert.equal((await call("view",media,"media")).file,"test");
    assert.equal((await call("reserve_v2",{...media,bytes:14},"media")).done,true);
    await assert.rejects(upload("reserve_v2",{user:student}), /session/);
    await assert.rejects(upload("reserve_v2",{device:student}), /session/);
    await assert.rejects(upload("reserve_v2",{slot:"video-2"}), /slot/);
    const info=await upload("reserve_v2");
    assert.equal(info.can_upload,true);
    assert.equal(info.pending,null);
    await assert.rejects(upload("bind_v2",{file,bytes:23}),/Invalid upload/);
    assert.deepEqual(await upload("bind_v2",{file}),{bound:file});
    assert.deepEqual(await upload("bind_v2",{file:"second-id"}),{existing:file});
    assert.equal(await upload("complete_v2",{file:"second-id"}),false);
    await upload("abort");
    assert.equal(await upload("complete",{file:"legacy"}),false);
    assert.equal((await upload("reserve_v2")).pending,file);
    assert.equal((await upload("reserve_v2",{bytes:42})).can_upload,false);
    await assert.rejects(upload("view"),/unavailable/);
    await as(u);
    await assert.rejects(call("submit",{...enter,current:opp,rev:moved.rev}),/clips/);
    await db.exec("reset role;update jv_exam.attempt set switched=now()-interval '120 seconds' where submitted is null;set role service_role");
    assert.equal((await upload("reserve_v2")).can_upload,false);
    await assert.rejects(upload("complete_v2",{file,device:student}),/session/);
    // Discard a successful reply, just as a network timeout would.
    await upload("complete_v2",{file});
    assert.equal(await upload("complete_v2",{file}),true);
    assert.equal(await upload("complete_v2",{file:"wrong"}),false);
    assert.deepEqual(await upload("reserve_v2"),{done:true});
    assert.equal((await upload("view")).file,file);
    // After a student has left, an admin can reconcile a verified pending ID.
    await db.exec("reset role");
    await db.query("insert into public.admin_users values($1,'admin')",[admin]);
    await db.query("insert into jv_exam.media(attempt,slot,pending_id,pending_bytes,mime,expires) values($1,'photo-0','unfinished',47,'image/jpeg',now()+interval '1 day'),($1,'photo-1','expired',47,'image/jpeg',now()-interval '1 minute')",[live.attempt]);
    await db.exec("set role service_role");
    await assert.rejects(upload("pending_v2"),/Admins only/);
    await assert.rejects(upload("recover_v2",{slot:"photo-0",file:"unfinished"}),/Admins only/);
    const recover=fields=>upload("recover_v2",{user:admin,slot:"photo-0",file:"unfinished",...fields});
    assert.deepEqual(await upload("pending_v2",{user:admin}),[{slot:"photo-0",file:"unfinished",bytes:47,mime:"image/jpeg"}]);
    assert.equal(await recover({file:"wrong"}),false);
    assert.equal(await recover({slot:"photo-1",file:"expired"}),false);
    assert.equal(await recover(),true);
    assert.equal(await recover(),true);
    assert.deepEqual(await upload("pending_v2",{user:admin}),[]);
    await db.exec("reset role");
    assert.equal((await db.query("select * from jv_exam.audit where action='recover:photo-0'")).rows.length,1);
    await db.exec("update jv_exam.media set expires=now()-interval '1 minute'; set role service_role");
    await assert.rejects(call("view", media, "media"), /unavailable/);
    await assert.rejects(upload("complete_v2",{file}),/Missing upload/);
    await assert.rejects(call("expired",{token:"bad"},"media"),/Invalid request/);
    const expired=()=>call("expired",{token},"media");
    assert.deepEqual((await expired()).map(row=>row.drive_id).sort(),[file,"test","unfinished","expired"].sort());
    for(const row of await expired())await call("deleted",{file:row.drive_id},"media");
    assert.deepEqual(await expired(),[]);
  } finally {
    await db.close();
  }
});
