import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, existsSync, readdirSync } from "node:fs";

test("navigation and browser icons have compact delivery copies", () => {
  const bytes = file => statSync("public/brand/"+file).size;
  assert.ok(bytes("javlin-nav.webp")+bytes("javlin-tab.png") < 18000);
  assert.ok(bytes("javlin-touch.png") < 24000);
  const html=readFileSync("index.html","utf8");
  assert.match(html,/sizes="64x64" href="\/brand\/javlin-tab.png"/);
  assert.match(html,/sizes="180x180" href="\/brand\/javlin-touch.png"/);
  for(const path of ["components/Navbar","components/Footer","assessments/Page"]){
    const source=readFileSync("src/"+path+".tsx","utf8");
    assert.doesNotMatch(source,/javlin-logo-transparent.png/);
    assert.match(source,/javlin-nav.webp/);
  }
  assert.ok(bytes("javlin-logo-transparent.png")>bytes("javlin-nav.webp"));
});

test("Cloudflare caches hashed bundles, revalidates the shell and excludes account pages",()=>{
  const headers=readFileSync("public/_headers","utf8");
  const rules=new Map(headers.split(/\n(?=\/)/).map(rule=>{
    const [path,...values]=rule.split("\n");
    return [path,values.filter(v=>v.includes("Cache-Control:")).map(v=>v.trim())];
  }));
  assert.deepEqual(rules.get("/assets/*"),["Cache-Control: public, max-age=31536000, immutable"]);
  for(const path of ["/","/index.html","/events","/firebase-messaging-sw.js"])
    assert.deepEqual(rules.get(path),["Cache-Control: no-cache"]);
  for(const path of ["/dashboard","/messages","/notifications","/settings","/tickets","/resumes","/admin*","/assessment/*","/login","/reset-password"])
    assert.deepEqual(rules.get(path),["Cache-Control: private, no-store"]);
  assert.equal(headers.match(/immutable/g)?.length,1);
  if (existsSync("dist/assets")) {
    for (const file of readdirSync("dist/assets")) assert.match(file,/-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/);
  }
});

test("Firebase SDK imports stay out of the critical path for guests",()=>{
  const src=readFileSync("src/lib/firebase.ts","utf8");
  assert.doesNotMatch(src,/^import (?!type\b).*from "firebase\//m);
  assert.doesNotMatch(src,/firebase\/analytics|initFirebaseAnalytics/);
  for (const sdk of ["app","messaging"])assert.ok(src.includes('import("firebase/'+sdk+'")'));
  assert.match(src,/pending \?\?= loadMessaging/);
});
