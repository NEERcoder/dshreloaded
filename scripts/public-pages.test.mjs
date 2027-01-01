// Run after the production build with public Supabase configuration.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync,readdirSync} from "node:fs";
const read = file=>readFileSync("dist/"+file,"utf8");
const root = "https://javlin.space/";

test("Every sitemap URL resolves to one indexable canonical page, without an account or JavaScript",()=>{
  const index = read("sitemap.xml");
  assert.match(index, /<sitemapindex /);
  const links = text=>Array.from(text.matchAll(/<loc>([^<]*)<\/loc>/g),m=>m[1]);
  const files=links(index);
  assert.ok(files.length);
  const found=new Set();
  let colleges=0;
  const directory=read("colleges.html");
  for(const sitemap of files){
    assert.ok(sitemap.startsWith(root+"sitemap-"));
    const xml=read(sitemap.slice(root.length));
    const pages=links(xml);
    if(sitemap.includes("sitemap-college-")) assert.equal(pages.length,1);
    for(const url of pages){
      assert.ok(url.startsWith(root));
      assert.ok(!found.has(url),url);
      found.add(url);
      const path=url.slice(root.length);
      assert.doesNotMatch(path,/^(admin|login|circle\/|assessments?|teams|settings|dashboard|notifications|resumes|apply|applications)|[?#]/);
      const html=read((path || "index")+".html");
      assert.ok(html.includes('rel="canonical" href="'+url+'"'),url);
      assert.ok(html.includes('property="og:url" content="'+url+'"'));
      assert.ok(html.includes('name="robots" content="index,follow'));
      const tag=key=>[...html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"\s*\/>/g)]
        .filter(m=>m[1]===key).map(m=>m[2]);
      assert.equal(tag("og:image").length,1,url);
      assert.deepEqual(tag("twitter:image"),tag("og:image"),url);
      assert.deepEqual(tag("twitter:card"),["summary_large_image"],url);
      assert.ok(tag("og:image:alt")[0],url);
      assert.match(html,/<h1>[^<]+<\/h1>/);
      const page=JSON.parse(html.match(/id="jv-page-jsonld"[^>]*>(.+?)<\/script>/)[1]);
      assert.equal(page.url,url);
      if(path.startsWith("explore/")){
        colleges++;
        assert.ok(directory.includes('href="/'+path+'"'),path);
        assert.equal(page.mainEntity["@type"],"CollegeOrUniversity");
        assert.ok(html.includes("Student reviews of "));
        if(page.mainEntity.aggregateRating) assert.ok(page.mainEntity.aggregateRating.ratingCount>0);
      }
    }
    for(const [,photo] of xml.matchAll(/<image:loc>https:\/\/javlin\.space\/(campuses\/[^<>]+)<\/image:loc>/g)){
      assert.ok(existsSync("dist/"+photo),photo);
    }
  }
  assert.equal(colleges,readdirSync("dist/explore").filter(file=>file.endsWith(".html")).length);
  assert.ok(colleges>0);
  for (const path of ["","colleges","college-reviews","opportunities/competitions","opportunities/internships"])
    assert.ok(found.has(root+path));
  console.log(found.size+" distinct URLs, "+colleges+" college pages, "+files.length+" child sitemaps");
});

test("Unknown paths use the Pages 404, while private deep links keep a non-indexable shell",()=>{
  const redirects=read("_redirects");
  assert.doesNotMatch(redirects,/^\/\*\s/m);
  assert.match(read("404.html"),/<h1>Page not found<\/h1>/);
  for(const path of ["404","admin","admin/assessments","dashboard","notifications","settings","messages","mark","login","signin","register","signup","reset-password","tickets","applications","certificates","resumes","assessments","app-shell"]){
    const source=read(path+".html");
    assert.match(source,/name="robots" content="noindex,nofollow"/,path);
    assert.match(source,/script type="module"/,path);
    assert.doesNotMatch(source,/rel="canonical"|id="jv-page-jsonld"|property="og:url"/,path);
  }
  for(const route of ["teams","apply","assessment","circle","certificate","join"])
    assert.ok(redirects.includes("/"+route+"/:id /app-shell.html 200"),route);
  for(const route of ["messages","tickets","certificates","certificate/*","signup","reset-password","login"])
    assert.ok(read("_headers").includes("/"+route+"\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: private, no-store"),route);
});

test("Social cards use an existing 1200 by 630 brand image and exactly one preview per page",()=>{
  const png=readFileSync("dist/brand/javlin-share.png");
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630]);
  assert.match(read("index.html"),/property="og:image" content="https:\/\/javlin\.space\/brand\/javlin-share.png"/);
});

test("Each public page is reachable from home and its internal links and assets exist",()=>{
  const locs=s=>Array.from(s.matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1].slice(root.length));
  const expected=new Set(locs(read("sitemap.xml")).flatMap(file=>locs(read(file))));
  let links=0,assets=0;
  const pending=new Set([""]);
  for (const path of pending) {
    const html=read((path || "index")+".html");
    const canonical=root+path;
    assert.equal(html.match(/rel="canonical"/g)?.length,1,path);
    const description=html.match(/name="description"\s+content="([^"]+)"/)?.[1];
    assert.ok(description,canonical);
    assert.ok(html.includes('property="og:description" content="'+description+'"'),canonical);
    for(const [,href,label] of html.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)) {
      assert.ok(label.trim()&&!/^(here|click here|more)$/i.test(label),path+" link "+href);
      const dest=new URL(href,canonical);
      assert.equal(dest.origin+"/",root);
      const next=dest.pathname.slice(1);
      assert.ok(expected.has(next),path+" points to "+href);
      if(dest.hash)assert.ok(read((next||"index")+".html").includes('id="'+dest.hash.slice(1)+'"'),href);
      pending.add(next);
      links++;
    }
    for (const [,asset] of html.matchAll(/(?:src|href)="(\/(?:assets|campuses|brand)\/[^"]+)"/g)) {
      assert.ok(existsSync("dist"+asset),asset);
      assets++;
    }
    const meta=html.match(/property="og:image" content="([^"]+)"/)?.[1];
    if (meta?.startsWith(root))assert.ok(existsSync("dist/"+meta.slice(root.length)),meta);
    assert.doesNotMatch(html,/token=private|<sample>/);
    if (path.startsWith("pulse/")||path.startsWith("events/")) {
      const section=path.split("/")[0];
      assert.ok(read(section+".html").includes('href="/'+path+'"'),path+" missing from its section");
      const hubTitle=read(section+".html").match(/<title>.*?<\/title>/)[0];
      assert.ok(!html.includes(hubTitle),path);
      if (section==="pulse")assert.ok(html.includes('property="og:type" content="article"'));
    }
  }
  assert.deepEqual([...pending].sort(),[...expected].sort());
  console.log("Crawled "+pending.size+" pages, "+links+" internal links and "+assets+" local asset references");
});
