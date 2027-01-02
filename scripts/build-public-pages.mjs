// Use the same metadata, photo selection, and public data as the React routes.
// Bundling these TypeScript helpers keeps Pages builds compatible with Node 20+.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { loadEnv } from "vite";
import { revisionTag } from "./release-check.mjs";
import { checkTarget } from "./pages-target.mjs";
import { createClient } from "@supabase/supabase-js";

const env = loadEnv("production",process.cwd(),"VITE_");
checkTarget(process.env,env);

const code = await build({
  stdin: { contents: ["privacyNotice","seo","detailRoute","jsonLd","campusPhotos","opportunityKind"].map(name=>
    'export * from "./src/lib/'+name+'.ts";').join("\n"), resolveDir:process.cwd() },
  format:"esm",platform:"node",bundle:true,write:false,
});
const {
  SITE_URL:origin, PAGE_META, privacySections, privacySummary, privacyContact, privacyReview, retentionNote, retentionSchedule, canonicalUrl, publicImage, campusPhotos, collegeMeta,
  collegeJsonLd, checkedDetailPath, eventPage, storyPage, opportunityMeta, webPageJsonLd, serializeJsonLd, isHackathonListing,
} = await import("data:text/javascript;base64," + Buffer.from(code.outputFiles[0].contents).toString("base64"));

const template = await readFile("dist/index.html","utf8");
const revision = process.env.CF_PAGES==="1" ? process.env.CF_PAGES_COMMIT_SHA :
  process.env.GITHUB_SHA || (env.VITE_SUPABASE_URL==="https://mock.supabase.co" ? "0".repeat(40) : undefined);
const base = process.env.CF_PAGES==="1" || revision
  ? template.replace(/<meta name="javlin-release"[^>]*>/g,"").replace("</head>",revisionTag(revision)+"\n</head>")
  : template;
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
const ns = ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const safe = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;")
  .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const link = (path,name) => '<a href="'+safe(path)+'">'+safe(name)+'</a>';
const para = text => text ? "<p>"+safe(text)+"</p>" : "";
const list = entries => entries.length ? "<ul>"+entries.map(e=>"<li>"+e+"</li>").join("")+"</ul>" : "";
const route = o => "/opportunities/"+o.id;
const campus = c => "/explore/"+c.slug;
const catalogue = {
  "/join":"Join JAVLIN", "/terms":"Terms and conditions", "/privacy":"Privacy policy",
  "/explore":"College directory", "/colleges":"Colleges in India", "/college-reviews":"College reviews",
  "/college-videos":"College videos", "/mentors":"Meet mentors",
  "/opportunities/internships":"Internships", "/opportunities/competitions":"Competitions",
  "/opportunities/certifications":"Certifications","/opportunities/research":"Research",
  "/hackathons":"Hackathons","/events":"Events","/crew":"Find teammates","/pulse":"Pulse","/circle":"Circle",
};
const nav = '<nav aria-label="Explore JAVLIN">'+Object.entries(catalogue).map(([p,t])=>link(p,t)).join(" · ")+"</nav>";
const toc = (title,items) => items.length ? "<h2>"+safe(title)+"</h2>"+list(items) : "";
const image = (src,alt) => src ? '<img width="480" loading="lazy" src="'+safe(src)+'" alt="'+safe(alt)+'">' : "";
function render(path,meta,heading,body,schema,cover) {
  const url = canonicalUrl(path);
  const {title,description}=meta;
  const img=publicImage(cover);
  const alt=img===publicImage() ? "JAVLIN internships, competitions and college reviews" : title;
  const tags = {
    "og:image:alt":alt,"twitter:image:alt":alt,"twitter:image":img,"og:type":schema?.["@type"]==="Article" ? "article" : "website",
    description,"og:title":title,"og:url":url,"og:description":description,"og:image":img,
    "twitter:card":"summary_large_image","twitter:title":title,
  };
  const head = '<meta name="robots" content="index,follow,max-image-preview:large" />\n'+
    '<meta name="twitter:description" content="'+safe(description)+'" />\n'+
    '<script type="application/ld+json" id="jv-page-jsonld" data-url="'+safe(url)+'">'+serializeJsonLd(schema)+'</script>';
  const main = '<main class="public-view">'+link("/","JAVLIN")+"<h1>"+safe(heading)+"</h1>"+body+nav+"</main>";
  return base
    .replace(/<title>.*?<\/title>/,()=>"<title>"+safe(title)+"</title>")
    .replace(/<link rel="canonical" href="[^"]+"\s*\/>/,()=>'<link rel="canonical" href="'+safe(url)+'" />')
    .replace(/<meta\s+(name|property)="([^"]+)"\s+content="[^"]*"\s*\/>/g,(tag,attr,key)=>
      Object.hasOwn(tags,key) ? '<meta '+attr+'="'+key+'" content="'+safe(tags[key])+'" />' : tag)
    .replace("</head>",()=>head+"\n</head>")
    .replace('<div id="root"></div>',()=>'<div id="root">'+main+"</div>");
}

function entry(path,modified,images=[]) {
  const date=modified ? "<lastmod>"+new Date(modified).toISOString()+"</lastmod>" : "";
  return "<url><loc>"+safe(canonicalUrl(path))+"</loc>"+date+
    images.map(url=>"<image:image><image:loc>"+safe(url)+"</image:loc></image:image>").join("")+"</url>";
}
const urlset = rows=>xml+"<urlset"+ns+' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'+rows.join("\n")+"\n</urlset>\n";
const maps=[];
async function sitemap(name,rows) {
  if (!rows.length) return;
  await writeFile("dist/"+name,urlset(rows));
  maps.push("<sitemap><loc>"+origin+"/"+name+"</loc></sitemap>");
}

// A top-level 404 disables Pages' automatic homepage fallback. Preserve the
// entry script so a public record created since the last build can still load.
async function buildShells() {
  const shell = base.replace(/<title>.*?<\/title>/, "<title>JAVLIN</title>")
    .replace(/<link rel="canonical"[^>]*>|<meta\s+(?:property="og:[^"]+"|name="(?:twitter:[^"]+|description)")[^>]*>/g,"")
    .replace("</head>", '<meta name="robots" content="noindex,nofollow" /></head>');
  const pages=["app-shell","mark","notifications","field","dashboard","applications","tickets",
    "settings","resumes","messages","certificates","admin","admin/assessments","assessments",
    "login","signin","register","signup","reset-password"];
  await mkdir("dist/admin",{recursive:true});
  await Promise.all(pages.map(name=>writeFile("dist/"+name+".html",shell)));
  const fallback = shell.replace("<title>JAVLIN", "<title>Page not found | JAVLIN")
    .replace('<div id="root"></div>', '<div id="root"><main class="missing-page"><p>404</p><h1>Page not found</h1>'+
      '<p>This link may be out of date. Try one of these pages.</p><nav aria-label="Find a page">'+
      link("/","Home")+link("/explore","Find a college")+link("/events","Events")+'</nav></main></div>');
  await writeFile("dist/404.html",fallback);
}

await buildShells();

async function buildPages() {
  const db = createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY,{auth:{persistSession:false}});
  async function read(table,columns,filter=q=>q) {
    const rows=[];
    for (;;) {
      const q=db.from(table).select(columns).order("id").range(rows.length,rows.length+499);
      const {data,error}=await filter(q);
      if(error) throw Error("Could not read public "+table+": "+error.message);
      rows.push(...data);
      if(data.length<500) return rows;
    }
  }
  const now=new Date().toISOString();
  const [colleges,listings,reviews,events,videos,stories]=await Promise.all([
    read("colleges","id,slug,name,campus,location,short_description,hero_image_url,popular_courses,categories,college_type,updated_at"),
    read("opportunities","id,category,field,title,organization,description,eligibility,mode,location,image_url,updated_at",
      q=>q.eq("status","published").or("deadline_effective.is.null,deadline_effective.gt."+now)),
    read("college_reviews","college_id,rating,review,created_at,updated_at",q=>q.eq("status","approved")),
    read("events","id,title,organizer,city,venue,starts_at,ends_at,description,image_url,updated_at",q=>q.eq("status","published").or("ends_at.is.null,ends_at.gt."+now)),
    read("videos","title,college_id",q=>q.eq("active",true)),
    read("pulse_posts","id,title,summary,content,image_url,published_at,updated_at",q=>q.eq("status","published")),
  ]);
  if(!colleges.length) throw Error("Refusing to replace the college sitemap with an empty directory.");
  colleges.sort((a,b)=>a.name.localeCompare(b.name));
  listings.sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
  reviews.sort((a,b)=>b.created_at.localeCompare(a.created_at));
  await Promise.all(["explore","opportunities","events","pulse"].map(dir=>mkdir("dist/"+dir,{recursive:true})));
  const paths=new Set();
  const collegeEntries=[];
  for(const c of colleges) {
    if(!/^[a-z0-9_-]+$/i.test(c.slug) || !c.slug || paths.has(c.slug)) throw Error("Invalid or duplicate college slug");
    paths.add(c.slug);
    const college={...c,courses:c.popular_courses ?? [],heroImageUrl:c.hero_image_url,about:c.short_description};
    const photos=campusPhotos(college).map(photo=>publicImage(photo.full)).filter(url=>url!==publicImage());
    const feedback=reviews.filter(r=>r.college_id===c.id);
    const ratings=feedback.map(r=>Number(r.rating));
    const data=collegeJsonLd(college,photos[0],ratings);
    const score=data.mainEntity.aggregateRating;
    const body=link("/explore","College directory")+
      para([...new Set([c.campus,c.location,c.college_type].filter(Boolean))].join(" · "))+
      image(photos[0],c.name+" campus") + para(c.short_description)+para(c.categories?.join(" · "))+
      toc("Courses at "+c.name,college.courses.map(safe))+
      "<h2>Student reviews of "+safe(c.name)+"</h2>"+
      (score ? para(score.ratingValue+" out of 5 from "+score.ratingCount+" student rating"+(score.ratingCount===1?"":"s"))+
        feedback.slice(0,4).map(r=>"<blockquote>"+safe(r.review)+"</blockquote>").join("") : para("No ratings yet. Be the first to review "+c.name+"."))+
      '<div id="write-review">'+link(campus(c)+"#write-review","Write a review of "+c.name)+'</div>'+
      toc("Campus videos",videos.filter(v=>v.college_id===c.id).map(v=>link("/college-videos?q="+encodeURIComponent(v.title),v.title)));
    const html=render(campus(c),collegeMeta(college,feedback.length),c.name,body,data,photos[0]);
    await writeFile("dist"+campus(c)+".html",html);
    const modified=[c.updated_at,...feedback.map(r=>r.updated_at || r.created_at)].filter(Boolean).sort().at(-1);
    const row=entry(campus(c),modified,photos);
    collegeEntries.push(row);
    // Root-level files cover the /explore/ URLs without relying on a special crawler permission.
    await sitemap("sitemap-college-"+c.slug+".xml",[row]);
  }
  const offers=[];
  for(const o of listings) {
    if(!/^[a-f0-9-]{36}$/i.test(o.id)) throw Error("Invalid opportunity ID");
    const meta=opportunityMeta(o);
    const path=route(o);
    const schema={"@context":"https://schema.org","@type":"WebPage",name:meta.title,description:meta.description,url:canonicalUrl(path)};
    const body=para([o.organization,o.category,o.location,o.mode].filter(Boolean).join(" · "))+para(o.description)+
      (o.eligibility ? "<h2>Eligibility</h2>"+para(o.eligibility) : "");
    await writeFile("dist"+path+".html",render(path,meta,o.title,body,schema,o.image_url));
    offers.push(entry(path,o.updated_at));
  }
  const eventRows=[];
  for (const e of events) {
    const path=checkedDetailPath("events",e.id);
    const meta=eventPage({...e,startsAt:e.starts_at,endsAt:e.ends_at,imageUrl:e.image_url});
    const date=e.starts_at ? new Intl.DateTimeFormat("en-IN",{dateStyle:"long",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(e.starts_at))+" IST" : "";
    const body=link("/events","All events")+para([e.organizer,date,e.venue,e.city].filter(Boolean).join(" · "))+para(e.description);
    await writeFile("dist"+path+".html",render(path,meta,e.title,body,meta.schema,meta.image));
    eventRows.push(entry(path,e.updated_at));
  }
  await sitemap("sitemap-events.xml",eventRows);
  const news=[];
  for (const p of stories) {
    const path=checkedDetailPath("pulse",p.id);
    const meta=storyPage({...p,imageUrl:p.image_url,publishedAt:p.published_at,updatedAt:p.updated_at});
    const body=link("/pulse","All campus news")+para(p.summary!==p.content ? p.summary : "")+para(p.content);
    await writeFile("dist"+path+".html",render(path,meta,p.title,body,meta.schema,meta.image));
    news.push(entry(path,p.updated_at || p.published_at));
  }
  await sitemap("sitemap-pulse.xml",news);
  const hubs=[];
  const collegeLinks=colleges.map(c=>link(campus(c),c.name)+" · "+safe(c.location));
  for(const [path,meta] of Object.entries(PAGE_META)) {
    const home=path==="/";
    const heading=home ? "Internships, competitions and college reviews for students" : catalogue[path] || meta.title.split(" | ")[0];
    let body=para(meta.description);
    if(path==="/privacy") {
      body=para(privacySummary)+para("Analytics stays off without JavaScript. To change your choice, enable JavaScript and open Privacy or Settings.")+
        privacySections.map(({title,paragraphs})=>"<h2>"+safe(title)+"</h2>"+paragraphs.map(para).join("")).join("")+
        "<h2>How long we keep information</h2><dl>"+
        retentionSchedule.map(([kind,duration])=>"<dt>"+safe(kind)+"</dt><dd>"+safe(duration)+"</dd>").join("")+
        "</dl>"+para(retentionNote)+"<h2>Privacy requests and complaints</h2>"+para(privacyContact)+para(privacyReview);
    }
    const items=listings.filter(o=>{
      if(home) return true;
      if(path==="/hackathons") return isHackathonListing(o);
      if(path.endsWith("/internships")) return ["internship","job","fellowship","scholarship"].includes(o.category);
      if(path.endsWith("/competitions")) return o.category==="competition" && !isHackathonListing(o);
      return path==="/opportunities/research" && o.category==="research" ||
        path==="/opportunities/certifications" && o.category==="certification";
    });
    body+=toc("Open opportunities",(home ? items.slice(0,12) : items).map(o=>link(route(o),o.title)+" · "+safe(o.organization)));
    if(path==="/colleges" || path==="/explore") body+=toc("Colleges by name",collegeLinks);
    if(path==="/college-reviews") body+=toc("Review a college",colleges.map(c=>link(campus(c),c.name+" reviews")));
    if(path==="/events") body+=toc("Student events",events.map(e=>link(checkedDetailPath("events",e.id),e.title)+" · "+safe(e.organizer)));
    if(path==="/pulse") body+=toc("Campus news",stories.sort((a,b)=>String(b.published_at).localeCompare(String(a.published_at))).map(p=>link(checkedDetailPath("pulse",p.id),p.title)));
    if(path==="/college-videos") body+=toc("Watch videos",videos.map(v=>link("/college-videos?q="+encodeURIComponent(v.title),v.title)));
    const html=render(path,meta,heading,body,webPageJsonLd(path));
    await writeFile(home?"dist/index.html":"dist"+path+".html",html);
    hubs.push(entry(path));
  }
  await sitemap("sitemap-pages.xml",hubs);
  await sitemap("sitemap-opportunities.xml",offers);
  await writeFile("dist/sitemap.xml",xml+"<sitemapindex"+ns+">\n"+maps.join("\n")+"\n</sitemapindex>\n");
  console.log("Built "+hubs.length+" public routes, "+collegeEntries.length+" college pages and sitemaps, "+offers.length+" open opportunities, "+eventRows.length+" events and "+news.length+" Pulse stories.");
}

if(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) await buildPages();
else if(process.env.CF_PAGES==="1") throw Error("Missing public data configuration for Pages build.");
else console.log("Offline build. Set the public Supabase URL and anon key to generate public pages.");
