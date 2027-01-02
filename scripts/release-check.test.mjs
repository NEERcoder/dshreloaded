import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {verifyRelease,revisionTag,captureBaseline,verifyRollback} from "./release-check.mjs";

const preview="https://1234abcd.dshreloadedjj.pages.dev";
const sha=process.env.GITHUB_SHA||"0".repeat(40);
const read=file=>readFileSync(new URL("../dist/"+file,import.meta.url),"utf8");
const expectedHeaders=read("_headers").split("\n");
const mainTag=revisionTag(sha);

// Serve the real generated files with the matching exact and global Pages
// rules for these paths. No local port, outbound request or redirect handling.
function fixture(origin,change=()=>{}) {
  return async (url,options)=>{
    assert.equal(options.method,"GET");
    assert.equal(options.credentials,"omit");
    assert.equal(options.redirect,"manual");
    assert.equal(options.cache,"no-store");
    assert.ok(options.signal);
    const address=new URL(url);
    assert.equal(address.origin,origin);
    assert.equal(address.search,"");
    const path=address.pathname;
    const missing=path==="/javlin-release-check-missing";
    const file=missing?"404.html":path==="/"?"index.html":path.slice(1)+(path.includes(".")?"":".html");
    const type=file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":
      file.endsWith(".xml")?"application/xml":"text/html";
    const result={headers:new Headers({"content-type":type}),body:read(file),status:missing?404:200};
    let applies=false;
    for(const line of expectedHeaders) {
      if(line.startsWith("/")) applies=line==="/*" || line===path;
      else if(applies && line.startsWith("  ")) {
        const i=line.indexOf(":");
        if(i>=0) result.headers.set(line.slice(0,i).trim(),line.slice(i+1).trim());
      }
    }
    change(path,result);
    return new Response(result.body,result);
  };
}

test("A release serves one revision, correct application assets and private shells",async()=>{
  const {pages,assets}=await verifyRelease(preview,sha,fixture(preview));
  assert.equal(pages,7);
  assert.ok(assets>=2);
  console.log("Verified offline release across",pages,"routes and",assets,"assets");
});

test("The checker stops on a mixed rollout, unsafe private caching, a broken script or a soft 404",async()=>{
  for(const [edit,reason] of [
    [(path,r)=>{if(path==="/events") r.body=r.body.replace(mainTag,"");},/revision/],
    [(path,r)=>{if(path==="/dashboard") r.headers.set("cache-control","public, max-age=3600");},/private caching/],
    [(path,r)=>{if(path==="/login") r.headers.delete("content-security-policy");},/security headers/],
    [(path,r)=>{if(path.endsWith(".js")) r.body="<html>bad fallback</html>";},/instead of an asset/],
    [(path,r)=>{if(path==="/") r.status=302;},/HTTP 302/],
    [(path,r)=>{if(r.status===404) r.status=200;},/HTTP 200/],
    [(path,r)=>{if(path==="/sitemap.xml") r.body="<xml/>";},/sitemap/],
  ]) await assert.rejects(verifyRelease(preview,sha,fixture(preview,edit)),reason);
});

test("No arbitrary host, route, deployment alias or invalid revision triggers a request",async()=>{
  let count=0;
  const blocked=()=>{count++;throw Error("private details omitted");};
  for(const invalid of [preview+"/login",preview+".invalid","http://javlin.space","https://example.test",
    "https://main.dshreloadedjj.pages.dev","https://javlin.space@outside.test"])
    await assert.rejects(verifyRelease(invalid,sha,blocked),/origin/);
  await assert.rejects(verifyRelease(preview,"short",blocked),/commit/);
  assert.equal(count,0);
  await assert.rejects(verifyRelease(preview,sha,blocked),/^Error: Network failure or timeout for \/$/);
  assert.equal(count,1);
});

test("A rollback rehearsal recognises the previous assets and rejects a partially restored release",async()=>{
  const site="https://javlin.space";
  let state="previous";
  const readOnly=fixture(site,(path,r)=>{
    if(state==="previous") r.body=r.body.replace(mainTag,"");
    else if(path==="/tickets") r.headers.set("cache-control","public");
    else if(path.endsWith(".js")) r.body+="\n/* changed entry */";
  });
  const before=await captureBaseline(readOnly);
  assert.match(before,/^[0-9a-f]{24}$/);
  state="broken";
  await assert.rejects(verifyRelease(site,sha,readOnly),/private caching/);
  await assert.rejects(verifyRollback(before,readOnly),/not been restored/);
  state="previous";
  await verifyRollback(before,readOnly);
  await assert.rejects(verifyRollback("",readOnly),/pre-release fingerprint/);
});
