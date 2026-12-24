import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("organization directory is admin-only, transactional and shared across both listing types", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create function public.is_admin() returns boolean language sql as
        'select current_setting(''app.admin'',true) = ''yes''';
      create table opportunities (organization text, created_at timestamp default now());
      create table events (organizer text, created_at timestamp default now());
      grant all on opportunities, events to authenticated;
      insert into opportunities(organization) values ('Science  Hub'),('science hub');
      insert into events(organizer) values ('  Arts Club ');
    `);
    const sql = readFileSync(new URL("../supabase/migrations/027_organization_directory.sql", import.meta.url), "utf8");
    await db.exec(sql);
    await db.exec(sql);
    const rows = async (sql) => (await db.query(sql)).rows;
    await db.exec("set role anon");
    await assert.rejects(rows("select * from organization_directory"), /permission denied/);
    await db.exec("set role authenticated");
    assert.deepEqual(await rows("select * from organization_directory"), []);
    await assert.rejects(rows("insert into organization_directory(name) values ('Oops')"), /row-level security/);
    await db.exec("set app.admin = 'yes'");
    assert.equal((await rows("select * from organization_directory")).length, 2);
    await db.exec("insert into events(organizer,organization_logo_url) values (' New  Club ', 'https://img.test/a')");
    assert.deepEqual(await rows("insert into opportunities(organization) values ('NEW club') returning organization, organization_logo_url"),
      [{ organization: "New Club", organization_logo_url: "https://img.test/a" }]);
    await db.exec(`
      update events set organization_logo_url = 'https://img.test/b' where organizer='New Club';
      update opportunities set organization=organization where organization='New Club';
    `);
    assert.deepEqual(await rows("select logo_url from organization_directory where name_key = 'new club'"), [{logo_url:"https://img.test/b"}]);
    await db.exec("update opportunities set organization='Arts Club' where organization='New Club'");
    assert.equal((await rows("select organization_logo_url from opportunities where organization='Arts Club'"))[0].organization_logo_url, null);
    await assert.rejects(rows("insert into events(organizer,organization_logo_url) values ('Bad','javascript:1')"));
    await db.exec("begin; insert into events(organizer) values ('Temporary'); rollback;");
    assert.equal((await rows("select * from organization_directory")).length, 3);
  } finally {
    await db.close();
  }
});
