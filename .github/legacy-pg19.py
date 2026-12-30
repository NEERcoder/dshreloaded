"""Local fixtures only. Run the archived security audit with the locked database."""
from pathlib import Path

# Reproduce the old migrations without touching today's sources.
source = Path("scripts/security-db-check.mjs").read_text()
source = source.replace("HEAD:supabase/migrations/", "175c93b3e63dd012ffbd83e61348bc25d37de748:supabase/migrations/")
source = source.replace("0.3.14", "0.6.1")
# PostgreSQL 19 now supports the old cast. Assert actual execution there, then
# roll it back. The following tests must still exercise the current migration.
old = "await error(original010, '42846', /cannot cast type uuid to bytea/);"
assert source.count(old) == 1
source = source.replace("original HEAD 010 fails uuid::bytea independently", "historical 010 runs on PG19 with the newly supported uuid cast")
source = source.replace(old, """await eq("select current_setting('server_version_num')::int >= 190000",true);
        await eq("select current_setting('server_version_num')::int < 200000",true);
        await db.exec("savepoint original_pg19");
        await db.exec(original010);
        await eq("select octet_length(gen_random_uuid()::bytea) = 16 and public.new_team_invite_code() ~ '^DSH-[A-Z2-9]{5}$'",true);
        await db.exec("rollback to savepoint original_pg19; release savepoint original_pg19");""")
Path("scripts/compat.mjs").write_text(source)
