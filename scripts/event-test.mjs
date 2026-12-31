import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
// The admin action must never issue a cascade delete, even for an event
// that looked empty before another student registered.
const access=readFileSync("src/lib/eventsAccess.ts","utf8")
const panel=readFileSync("src/components/admin/SectionAdminPanels.tsx","utf8")
assert.doesNotMatch(access,/\.delete\s*\(/)
assert.doesNotMatch(panel,/deleteEvent/)
assert.match(panel,/changeStatus\(event, "archived"\)/)
assert.match(panel,/changeStatus\(event, "draft"\)/)
assert.match(access,/\.eq\("status", expected\)/)

const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create schema jv_student;create schema storage;create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid());insert into auth.users default values;
create function auth.uid() returns uuid language sql as 'select id from auth.users limit 1';
create function public.is_admin() returns boolean language sql as 'select false';
create table events(id uuid primary key default gen_random_uuid(),status text default 'published',ends_at timestamptz,registration_deadline date,title text,venue text,organizer text,organization_logo_url text,image_url text,starts_at timestamptz);
insert into events default values;
create table student_notifications(type text constraint student_notifications_type_check check(true),subject text,destination uuid,user_id uuid);
create table storage.objects(bucket_id text,name text);create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);`)
await db.exec(readFileSync('supabase/migrations/20261229170000_event_passes.sql','utf8'))
await db.exec(`update events set questions='[{"label":"College","type":"text","required":true}]'`)
const register=()=>db.query(`select event_gate(id,'Test','["Sample College"]') from events`)
await register();await register()
assert.equal((await db.query("select * from student_notifications")).rows.length,1)
const scan=async()=> (await db.query("select event_gate(event_id,null,null,token) result from event_passes")).rows[0].result
await assert.rejects(scan(),/Admins only/)
await db.exec("create or replace function public.is_admin() returns boolean language sql as 'select true'")
// Archiving is a status update. The original answers, QR and check-in
// state must survive archiving, restoring as a draft and republishing.
const passes=async()=> (await db.query("select token,attendee,answers,used from event_passes")).rows
const original=await passes()
assert.equal(original.length,1)
assert.equal(original[0].answers[0].value,"Sample College")
for(const state of ["archived","draft"]) {
  await db.query("update events set status=$1",[state])
  await assert.rejects(register(),/Registration closed/)
  assert.match(await scan(),/^Invalid/)
  assert.deepEqual(await passes(),original)
}
await db.exec("update events set status='published'")
assert.match(await scan(),/^Admit/)
const admitted=await passes()
assert.ok(admitted[0].used)
await db.exec("update events set status='archived'; update events set status='draft'; update events set status='published'")
assert.deepEqual(await passes(),admitted)
assert.match(await scan(),/^Already used/)
assert.equal((await db.query("select * from student_notifications")).rows.length,1)
// Offline recovery rehearsal. All data above is synthetic. A database image
// includes the file references only. It cannot verify object storage or Drive.
const backup=await db.dumpDataDir("none")
await db.close()
const start=performance.now()
const restored=new PGlite({loadDataDir:backup})
try {
  const recovered=await restored.query("select token,attendee,answers,used from event_passes")
  assert.deepEqual(recovered.rows,admitted)
  const result=await restored.query("select event_gate(event_id,null,null,token) result from event_passes")
  assert.match(result.rows[0].result,/^Already used/)
  assert.equal((await restored.query("select * from student_notifications")).rows.length,1)
  console.log("PASS synthetic ticket restore and replay check in "+Math.round(performance.now()-start)+" ms")
} finally {
  await restored.close()
}
console.log('pass')
