// Static, read-only checks. No app JavaScript execution, account or database access.
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";

const site="https://javlin.space";
const preview=/^https:\/\/[a-f0-9]{8}\.dshreloadedjj\.pages\.dev$/;
const asset=/^\/assets\/[A-Za-z0-9_-]+\.(js|css)$/;
const publicPages=["/","/events"];
const privatePages=["/login","/dashboard","/tickets","/messages"];
const notFound="/javlin-release-check-missing";
const digest=text=>createHash("sha256").update(text).digest("hex").slice(0,24);

export function revisionTag(commit) {
  if(!/^[0-9a-f]{40}$/.test(commit)) throw Error("Expected the full Git commit for this build");
  return '<meta name="javlin-release" content="'+digest("javlin-pages:"+commit)+'">';
}

function check(condition,message) {
  if(!condition) throw Error(message);
}

function entries(html) {
  const paths=[];
  for(const tag of html.match(/<(?:script|link)\b[^>]*>/gi)??[]) {
    if(!/\btype="module"|\brel="(?:stylesheet|modulepreload)"/.test(tag)) continue;
    const path=tag.match(/\s(?:src|href)="([^"]+)"/)?.[1];
    check(path && asset.test(path),"Missing or unexpected application asset");
    paths.push(path);
  }
  check(paths.length<=24 && paths.some(s=>s.endsWith(".css")) && paths.some(s=>s.endsWith(".js")) &&
    /<script\b[^>]*type="module"[^>]*src="\/assets\/[\w-]+\.js"/.test(html),"Incomplete application entry");
  return [...new Set(paths)].sort();
}

// All requests are anonymous static GETs. Never follow a redirect, including
// login redirects from protected previews. Do not log bodies or input URLs.
async function get(origin,path,request,status=200) {
  let response;
  try {
    response=await request(origin+path,{method:"GET",redirect:"manual",credentials:"omit",
      cache:"no-store",signal:AbortSignal.timeout(10000)});
  } catch { throw Error("Network failure or timeout for "+path); }
  const type=response.headers.get("content-type")??"";
  const expected=path.endsWith(".js") ? /^(?:application|text)\/javascript\b/i :
    path.endsWith(".css") ? /^text\/css\b/i : path.endsWith(".xml") ? /^(?:text|application)\/xml\b/i : /^text\/html\b/i;
  if(response.status!==status || !expected.test(type)) {
    await response.body?.cancel();
    throw Error("Unexpected status or content type for "+path+" (HTTP "+response.status+")");
  }
  let body;
  try {body=await response.text();} catch {throw Error("Incomplete response for "+path);}
  check(body.trim().length>0,"Empty response for "+path);
  return {body,headers:response.headers};
}

export async function verifyRelease(origin,commit,request=fetch) {
  check(origin===site || preview.test(origin),"Use the production origin or an immutable JAVLIN Pages preview");
  const tag=revisionTag(commit);
  let assets;
  for(const path of [...publicPages,...privatePages,notFound]) {
    const {body,headers}=await get(origin,path,request,path===notFound?404:200);
    check(body.includes(tag) && body.match(/name="javlin-release"/g)?.length===1,"Unexpected revision on "+path);
    check(headers.get("x-content-type-options")==="nosniff" &&
      /frame-ancestors 'none'/.test(headers.get("content-security-policy")||""),"Missing security headers on "+path);
    const current=entries(body);
    assets??=current;
    check(current.join()===assets.join(),"Mixed application versions on "+path);
    if(publicPages.includes(path)) {
      check(body.includes('rel="canonical" href="'+site+path+'"') &&
        body.includes('<main class="public-view">'),"Missing public content on "+path);
    } else {
      check(body.includes('name="robots" content="noindex,nofollow"'),"Missing search exclusion on "+path);
      if(path===notFound) check(body.includes("Page not found"),"Missing error page");
      else {
        const cache=(headers.get("cache-control")||"").toLowerCase().split(",").map(s=>s.trim());
        check(cache.includes("no-store") && cache.includes("private") && !cache.includes("public") &&
          /noindex/i.test(headers.get("x-robots-tag")||""),"Check private caching and indexing on "+path);
      }
    }
  }
  for(const path of assets) {
    const {body}=await get(origin,path,request);
    check(!/^\s*</.test(body),"HTML instead of an asset");
  }
  const map=await get(origin,"/sitemap.xml",request);
  check(map.body.includes("<sitemapindex") && map.body.includes(site+"/sitemap-pages.xml"),"Invalid sitemap index");
  return {pages:publicPages.length+privatePages.length+1,assets:assets.length};
}

// The original deployment predates the revision marker. Record the assets
// separately before a release. Check the Cloudflare deployment ID as well.
async function baseline(request) {
  let paths;
  for(const path of publicPages) {
    const {body}=await get(site,path,request);
    check(body.includes('rel="canonical" href="'+site+path+'"') &&
      body.includes('<main class="public-view">'),"Missing baseline content on "+path);
    const current=entries(body);
    paths??=current;
    check(current.join()===paths.join(),"Baseline pages disagree");
  }
  const manifest=[];
  for(const path of paths) {
    const {body}=await get(site,path,request);
    check(!/^\s*</.test(body),"Invalid baseline asset");
    manifest.push([path,digest(body)]);
  }
  return digest(JSON.stringify(manifest));
}

export async function captureBaseline(request=fetch) {
  return baseline(request);
}

export async function verifyRollback(expected,request=fetch) {
  check(typeof expected==="string" && /^[a-f0-9]{24}$/.test(expected),"Use the pre-release fingerprint");
  check(await baseline(request)===expected,"Previous application assets have not been restored");
}

async function main(args) {
  if(args.length===1 && args[0]==="baseline") {
    console.log("Production asset fingerprint",await captureBaseline());
    return;
  }
  if(args.length===2 && args[0]==="restored") {
    await verifyRollback(args[1]);
    console.log("Previous application assets match. Verify the deployment ID and key flows.");
    return;
  }
  check(args.length===2,"Usage: node scripts/release-check.mjs <origin> <40-character-commit>");
  const result=await verifyRelease(args[0],args[1]);
  console.log("Verified",result.pages,"routes,",result.assets,"assets and the sitemap");
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
