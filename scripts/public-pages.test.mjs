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
