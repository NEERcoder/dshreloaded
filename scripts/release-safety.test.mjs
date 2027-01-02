import test from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {readdirSync,readFileSync} from "node:fs";

const dist=new URL("../dist/",import.meta.url);
const files=readdirSync(fileURLToPath(dist),{recursive:true,withFileTypes:true})
  .filter(f=>f.isFile() && /\.(html|m?js|map|json|css|xml|txt)$/i.test(f.name));
const tracker=/googletagmanager\.com|google-analytics\.com|analytics\.google\.com/i;

// Inspect Vite's generated tag format. This is a regression check, not an
// HTML sanitizer. Runtime consent and payloads are tested in Chrome.
function unexpectedStartup(html) {
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  if (scripts.length!==(html.match(/<script\b/gi)||[]).length) return true;
  for(const [,attrs,body] of scripts) {
    const src=attrs.match(/\ssrc\s*=\s*["']([^"']*)["']/i);
    if(src) {
      if(body.trim() || !/^\/assets\/[\w.-]+\.js$/.test(src[1])) return true;
    } else {
      if(!/\stype\s*=\s*["']application\/ld\+json["']/i.test(attrs) || /\ssrc\s*=/i.test(attrs)) return true;
      try { JSON.parse(body); } catch {return true;}
    }
  }
  return (html.match(/<(?:link|img|iframe|noscript)\b[^>]*>/gi)||[]).some(tag=>tracker.test(tag));
}

function serverCredential(text) {
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|GOCSPX-[\w-]{16,}|sb_secret_[\w-]{16,}|postgres(?:ql)?:\/\/[^\s/:]+:[^\s/]+@/i.test(text)) return true;
  for(const [,payload] of text.matchAll(/\beyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) {
    try {
      if(JSON.parse(Buffer.from(payload,"base64url").toString()).role==="service_role") return true;
    } catch { /* Not a JSON token. */ }
  }
  return false;
}

test("Build checks reject unsafe samples while allowing structured data and public keys",()=>{
  assert.equal(unexpectedStartup('<script type="application/ld+json">{"name":"JAVLIN"}</script><script type="module" src="/assets/index-example.js"></script>'),false);
  for(const tag of ['<script>run()</script>','<script src="//example.test/script.js"></script>',
    '<link rel="preconnect" href="https://www.google-analytics.com">','<script src="/usage.js"></script>'])
    assert.ok(unexpectedStartup(tag));
  const fixture=role=>"eyJmaXh0dXJlIjp0cnVlfQ."+Buffer.from(JSON.stringify({role})).toString("base64url")+".fixture";
  assert.equal(serverCredential(fixture("anon")),false);
  assert.equal(serverCredential(fixture("service_role")),true);
  assert.equal(serverCredential("sb_secret_"+"x".repeat(20)),true);
});

test("Generated pages load only local app scripts and the frontend has no known server credential markers",()=>{
  let pages=0;
  for(const file of files) {
    const contents=readFileSync(file.parentPath+"/"+file.name,"utf8");
    // Never include source text, matched credentials or decoded payloads in errors.
    if(serverCredential(contents)) assert.fail("Possible server credential in "+file.name);
    if(file.name.endsWith(".html")) {
      pages++;
      if(unexpectedStartup(contents)) assert.fail("Unexpected startup tag in "+file.name);
    }
    if(file.name.endsWith(".js") && file.name!=="usage.js" &&
      /analytics\/already-initialized|analytics\/no-api-key|googletagmanager\.com\/(?:gtm\.js|gtag\/js)/i.test(contents))
      assert.fail("Unexpected analytics loader in "+file.name);
  }
  assert.ok(pages>1,"Run the isolated public page build first");
  console.log("Checked",pages,"HTML pages and",files.length,"text assets in total");
});

test("The measurement frame keeps its opaque origin and suppresses the referring URL",()=>{
  const meter=readFileSync(new URL("../src/components/UsageMeter.tsx",import.meta.url),"utf8");
  const isolated=readFileSync(new URL("usage.js",dist),"utf8");
  assert.ok(meter.includes('setAttribute("sandbox","allow-scripts")'));
  assert.ok(!meter.includes("allow-same-origin"));
  assert.ok(meter.includes('frame.referrerPolicy="no-referrer"'));
  assert.ok(!/parent\.document|localStorage|sessionStorage|document\.cookie|gtm\.js/.test(isolated));
});
