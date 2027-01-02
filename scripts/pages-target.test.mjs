import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {checkTarget} from "./pages-target.mjs";

const live="p".repeat(20)+".supabase.co";
const stage="s".repeat(20)+".supabase.co";
const preview={CF_PAGES:"1",CF_PAGES_BRANCH:"staging",JAVLIN_STAGING_SUPABASE_HOST:stage,JAVLIN_PRODUCTION_SUPABASE_HOST:live};
const env={VITE_SUPABASE_URL:"https://"+stage,VITE_SUPABASE_ANON_KEY:"sb_publishable_fixture"};
const token=role=>"fixture."+Buffer.from(JSON.stringify({role})).toString("base64url")+".fixture";

test("Pages refuses unknown or shared preview destinations before a public data read",()=>{
  assert.doesNotThrow(()=>checkTarget(preview,env));
  assert.doesNotThrow(()=>checkTarget({...preview,CF_PAGES_BRANCH:"main"},
    {...env,VITE_SUPABASE_URL:"https://"+live,VITE_SUPABASE_ANON_KEY:token("anon")}));
  assert.doesNotThrow(()=>checkTarget({},{}));
  for(const change of [{CF_PAGES_BRANCH:""},{JAVLIN_STAGING_SUPABASE_HOST:""},
    {JAVLIN_PRODUCTION_SUPABASE_HOST:""},{JAVLIN_PRODUCTION_SUPABASE_HOST:stage}])
    assert.throws(()=>checkTarget({...preview,...change},env));
  for(const url of ["https://"+live,"http://"+stage,"https://"+stage+".invalid","https://"+stage+"@example.test"])
    assert.throws(()=>checkTarget(preview,{...env,VITE_SUPABASE_URL:url}),/Preview blocked/);
  for(const key of ["",token("service_role"),"fixture-only","sb_secret_"+"fixture"])
    assert.throws(()=>checkTarget(preview,{...env,VITE_SUPABASE_ANON_KEY:key}),
      err=>!key||!err.message.includes(key));
});

test("The public build stops before asking Supabase for any tables",()=>{
  // Interrupt any attempted network call before it leaves the child process.
  const guard='globalThis.fetch=()=>{process.exit(23)};import("./scripts/build-public-pages.mjs").then(()=>process.exit(24),e=>process.exit(e.message.startsWith("Preview blocked")?0:25))';
  const run=spawnSync(process.execPath,["--input-type=module","-e",guard],{
    timeout:30000,env:{PATH:process.env.PATH,HOME:process.env.HOME,...preview,...env,VITE_SUPABASE_URL:"https://"+live}
  });
  assert.equal(run.status,0,"An unsafe preview must fail before a fetch");
});
