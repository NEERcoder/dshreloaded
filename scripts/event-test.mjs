import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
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
const register=()=>db.query("select event_gate(id,'Test','[]') from events")
await register();await register()
assert.equal((await db.query("select * from student_notifications")).rows.length,1)
const scan=async()=> (await db.query("select event_gate(event_id,null,null,token) result from event_passes")).rows[0].result
await assert.rejects(scan(),/Admins only/)
await db.exec("create or replace function public.is_admin() returns boolean language sql as 'select true'")
assert.match(await scan(),/^Admit/)
assert.match(await scan(),/^Already used/)
await db.close()
console.log('pass')
