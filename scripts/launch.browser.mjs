// Run after a Vite build using mock.supabase.co and a dummy public key.
// Requires Node 22+ and Chrome. No Supabase project or production origin is used.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, resolve, sep } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const root = resolve("dist");
let releaseDashboard;
const dashboardBundle = new Promise(resolve => {releaseDashboard=resolve;});
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path==="/mock-google-tag.js") {
    assert.equal(request.headers.referer,undefined);
    response.writeHead(200,{"Content-Type":"text/javascript"});
    response.end(`
      let isolated=false;
      try{void parent.document.body}catch{isolated=true}
      const report=()=>parent.postMessage({testUsage:true,isolated,ref:document.referrer,
        events:dataLayer.filter(i=>i[0]==="event").map(i=>[i[1],i[2]])},"*");
      report();
      const push=dataLayer.push.bind(dataLayer);
      dataLayer.push=(...items)=>{const n=push(...items);report();return n;};
    `);
    return;
  }
  // Exercise real pre-rendered detail pages, the app shell and the 404 fallback.
  let file = resolve(root, path==="/" ? "index.html" : "."+path+(extname(path)?"":".html"));
  let status=200;
  if (!extname(path) && !existsSync(file)) {
    const client=/^\/(?:assessment|teams|apply|circle|join|certificate)\/[^/]+$/.test(path);
    file=resolve(root,client ? "app-shell.html" : "404.html");
    if (!client) status=404;
  }
  if (!file.startsWith(root + sep)) return response.writeHead(403).end();
  try {
    if (path.startsWith("/assets/DashboardPage-") && path.endsWith(".js")) await dashboardBundle;
    // Keep the browser offline, even during opt-in. Replace only the tag
    // destination and production origin in the isolated test document.
    let content = await readFile(file);
    if (path==="/usage.js") {
      content=content.toString().replace("https://javlin.space",origin)
        .replace("https://www.googletagmanager.com/gtag/js?id=","/mock-google-tag.js?id=");
    }
    const types = {".js":"text/javascript",".css":"text/css",".html":"text/html",".woff2":"font/woff2",".svg":"image/svg+xml"};
    response.writeHead(status, {"Content-Type":types[extname(file)] || "application/octet-stream",
      "Content-Security-Policy":"default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'"});
    response.end(content);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const profile = await mkdtemp(tmpdir()+"/javlin-layout-");
const browser = spawn(process.env.CHROME_BIN || "google-chrome",
  ["--headless","--disable-background-networking","--disable-dev-shm-usage","--remote-debugging-pipe","--user-data-dir="+profile,"about:blank"],
  {stdio:["ignore","ignore","ignore","pipe","pipe"]});
let sequence=0, buffer="", sessionId;
const pending=new Map();
browser.stdio[4].setEncoding("utf8");
browser.stdio[4].on("data",chunk=>{
  const parts=(buffer+chunk).split("\0");
  buffer=parts.pop();
  for(const part of parts){
    const message=JSON.parse(part);
    pending.get(message.id)?.(message);
  }
});
function cmd(method,params={}){
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error("Chrome timeout on "+method)),15000);
    pending.set(id,msg=>{
      clearTimeout(timeout); pending.delete(id);
      if(msg.error) reject(Error(msg.error.message)); else resolve(msg.result);
    });
    browser.stdio[3].write(JSON.stringify({id,sessionId,method,params})+"\0");
  });
}
async function evaluate(expression){
  const r=await cmd("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || expression);
  return r.result.value;
}
async function until(condition){
  for(let n=0;n<100;n++){
    if(await evaluate('!!('+condition+')')) return;
    await pause(80);
  }
  throw Error("Timed out waiting for "+condition);
}
function fixtures(){
  window.testReports=[];
  window.addEventListener("message",e=>{if(e.data?.testUsage)window.testReports.push(e.data);});
  const id=i=>"eeeeeeee-1111-4222-8333-"+String(i).padStart(12,"0");
  const user={id:id(99),aud:"authenticated",role:"authenticated",email:"student@example.test",user_metadata:{},app_metadata:{}};
  if(["/signup","/login","/reset-password"].includes(location.pathname)) localStorage.removeItem("sb-mock-auth-token");
  else localStorage.setItem("sb-mock-auth-token",JSON.stringify({user,access_token:"test-only",refresh_token:"fake",expires_at:Date.now()/1000+7200,token_type:"bearer"}));
  const events=Array.from({length:16},(_,i)=>({
    id:id(i),image_url:"/brand/javlin-symbol.png",title:"Campus festival "+i,city:"City "+(i%4),organizer:"Student Society",status:"published",featured:true,
    description:"Workshop and discussion for students.",eligibility:"Open to all",venue:"Campus",starts_at:"2099-03-15T09:00:00Z",
    questions:["College","Email","Photo"].map((label,k)=>({label,type:["text","email","file"][k],required:true}))
  }));
  if(location.search.includes("long=1"))events[2].questions.push(
    {label:"Course",type:"text",required:true},{label:"Extra note",type:"text",required:false}
  );
  window.transitions=[];
  if(document.startViewTransition){
    const start=document.startViewTransition.bind(document);
    document.startViewTransition=change=>{
      const info={finished:false};
      window.transitions.push(info);
      const transition=start(()=>{
        const result=change();
        info.waitsForData=!!result?.then;
        return result;
      });
      transition.ready.then(()=>{
        info.duration=getComputedStyle(document.documentElement,"::view-transition-group(carry)").animationDuration;
      },()=>{info.skipped=true});
      transition.finished.then(()=>{info.finished=true});
      return transition;
    };
  }
  window.reads=[];
  window.fetch=async (input,options={})=>{
    const url=new URL(input.url||input,location.href);
    if(url.hostname!=="mock.supabase.co") throw Error("No external requests allowed");
    const table=url.pathname.split("/").pop();
    window.reads.push([table,url.search,options.method || "GET",options.cache]);
    await new Promise(resolve=>setTimeout(resolve,60));
    let data=[];
    if(["token","recover","signup"].includes(table)){
      if(window.authReply) return Response.json({message:window.authReply},{status:400});
      return Response.json(table==="signup"?user:{});
    }
    if(table==="user")data=user;
    if(table==="is_admin")data=location.pathname.startsWith("/admin");
    if(table==="admin_users" && location.pathname.startsWith("/admin"))data=[{id:id(320),user_id:user.id,role:"admin"}];
    if(url.pathname.startsWith("/storage/v1/object/event-docs/")){
      window.uploads=(window.uploads||0)+1;
      return Response.json({Key:url.pathname.split("/object/")[1]});
    }
    if(table==="event_gate"){
      window.registration=JSON.parse(options.body);
      window.ticket={event_id:window.registration.ev,attendee:window.registration.person,
        token:id(890),summary:{title:"Mock event",org:"Society",venue:"Campus"}};
      // Simulate a commit followed by a lost response and an offline read.
      window.cannotConfirm=true;
      return Response.json({message:"Connection lost"},{status:503});
    }
    if(table==="event_passes" && window.ticket){
      if(window.cannotConfirm)return Response.json({message:"Unavailable"},{status:503});
      data=[window.ticket];
    }
    if(table==="event_passes" && location.pathname==="/admin"){
      if(url.searchParams.get("select")==="answers") data=[{answers:[{label:"College",type:"text",value:"Sample College"}]}];
      else {
        const from=Number(url.searchParams.get("offset"));
        const limit=Number(url.searchParams.get("limit"));
        data=Array.from({length:51},(_,i)=>({holder:id(400+i),attendee:"Student "+i,used:null})).slice(from,from+limit);
      }
    }
    if(table==="assessment_student" && location.search==="?widget-test"){
      data=window.failedWidget?[{id:id(600),title:"Test interview"}]:[null];
      window.failedWidget=true;
    }
    if(table==="assessment_admin"){
      const {p_op,p_data}=JSON.parse(options.body);
      window.adminReads??=[];
      window.adminReads.push([p_op,p_data]);
      const paper={id:id(600),title:"Mock assessment",kind:"interview",published:true,active:0,
        attempts:1,opens:"2026-01-01",closes:"2026-01-02",count:1,settings:{},
        questions:[{id:id(601),type:"video",text:"What did you learn?",points:10}]};
      const review={id:id(602),name:"Mock candidate",submitted:"2026-01-01",started:"2026-01-01",
        strikes:0,events:[],media:window.checked?["video-0"]:[],marks:{},answers:{}};
      if(p_op==="list")data={papers:[paper],targets:[]};
      if(p_op==="get")data=paper;
      if(p_op==="roster"){
        if(window.offlineRoster)return Response.json({message:"Unavailable"},{status:400});
        data=[review];
      }
      if(p_op==="review")data=review;
    }
    if(table==="assessment-media"){
      if(options.body.get("action")!=="recover" || options.body.get("attempt")!==id(602))
        return Response.json({error:"Wrong attempt"},{status:400});
      window.checked=true;
      return Response.json({recovered:["video-0"],remaining:0});
    }
    if(table==="saved_listings")data=[6,5,4,3,2,1].map(i=>({opportunity_id:id(i)}));
    if(table==="opportunities" && url.searchParams.get("id")?.startsWith("in.")){
      data=[1,2,3,5,6].map(i=>({id:id(i),title:"Listing "+i,organization:"Example Club"}));
    }
    if(table==="student_connections")data=[
      {id:id(201),requester_user_id:id(1),recipient_user_id:user.id,status:"pending"},
      {id:id(202),requester_user_id:user.id,recipient_user_id:id(2),status:"pending"},
      {id:id(203),requester_user_id:user.id,recipient_user_id:id(3),status:"accepted"}
    ];
    if(table==="profiles" && url.searchParams.get("user_id")?.startsWith("in.")){
      data=[1,2,3].map(i=>({user_id:id(i),full_name:"Peer "+i,is_public:true}));
    }
    if(table==="homepage_animations")data=[{id:id(55),title:"Sample decoration",enabled:true,file_url:"/brand/javlin-nav.webp"}];
    if(table==="events" && location.search.includes("retry-events")){
      const n=window.reads.filter(([table])=>table==="events").length;
      if(n===1) return Response.json({message:'relation "public.events" does not exist'},{status:404});
      if(n===2) return Response.json({message:"Could not load events"},{status:400});
    }
    if(table==="events")data=url.searchParams.has("id")?events.filter(e=>"eq."+e.id===url.searchParams.get("id")):events;
    if(table==="pulse_posts" && location.pathname.startsWith("/pulse")){
      const requested=url.searchParams.get("id");
      const story=i=>({id:id(i),title:"Campus news "+i,summary:"Council elections",content:"Registration opens in June.",
        category:"announcement",published_at:"2026-12-01T10:00:00Z",updated_at:"2026-12-02T10:00:00Z"});
      data=!requested?[story(3)]:requested==="eq."+id(55)?[story(55)]:[];
    }
    if(location.pathname.startsWith("/apply/")){
      if(table==="student_resumes") data=[{id:id(66),title:"Sample résumé",kind:"external",external_url:"https://example.test/sample",is_default:true}];
      if(table==="get_internship_application_form")
        data={internship:{id:id(11),title:"Test internship",organization:"Learning Lab",accepting:true},questions:[]};
      if(table==="submit_internship_application"){
        window.submission=JSON.parse(options.body);
        data={result:"created",applicationId:id(22),status:"submitted",submittedAt:"2026-10-12T13:00:00Z"};
      }
    }
    if(table==="student_chat")data=0;
    if(table==="colleges")data=[{id:id(96),name:"College",slug:"college",location:"Delhi",categories:[]}];
    if(table==="get_own_profile")data=location.search.includes("new-user")?[]:[{id:id(97),user_id:user.id,gender:"other",course:"BA",year_of_study:2,full_name:"Example Student",is_public:true}];
    const headers={"content-type":"application/json","content-range":"*/0"};
    return new Response(options.method==="HEAD"?null:JSON.stringify(data),{headers});
  };
}
async function authForm(page, reply) {
  await visit(page==="reset"?"/reset-password":"/"+page);
  await until('document.getElementById("'+page+'-email")');
  await evaluate(`(()=>{
    window.authReply=${JSON.stringify(reply)};
    const fill=(el,value)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,value);
      el.dispatchEvent(new Event("input",{bubbles:true}));
    };
    const email=document.getElementById("${page}-email");
    fill(email,"student@example.test");
    const pass=document.getElementById("${page}-password");
    if(pass) fill(pass,"example-only");
    email.form.requestSubmit();
  })()`);
  if(page==="signup") {
    await until('document.activeElement.id==="signup-adult" && document.querySelector("#signup-adult-error")');
    assert.equal(await evaluate('window.reads.some(([k])=>k==="signup")'),false);
    assert.equal(await evaluate('document.querySelector("#signup-adult").checked'),false);
    await evaluate('document.querySelector("#signup-adult").click()');
    await until('!document.querySelector("#signup-adult-error")');
    await evaluate('document.querySelector("#signup-email").form.requestSubmit()');
  }
}

// Check rendered solid colours (including nested panels) instead of class names.
async function contrast(selector,property="color") {
  const pair=await evaluate(`(()=>{
    const el=document.querySelector(${JSON.stringify(selector)});
    let bg;
    for(let p=el;p;p=p.parentElement){
      bg=getComputedStyle(p).backgroundColor;
      if(bg!=="rgba(0, 0, 0, 0)")break;
    }
    return [getComputedStyle(el)[${JSON.stringify(property)}],bg];
  })()`);
  const light=pair.map(color=>{
    assert.match(color,/^rgb\(/,selector+" "+color);
    const [r,g,b]=color.match(/\d+/g).map(n=>n/255).map(x=>x<=0.04045?x/12.92:((x+.055)/1.055)**2.4);
    return r*.2126+g*.7152+b*.0722;
  });
  const ratio=(Math.max(...light)+.05)/(Math.min(...light)+.05);
  const required=property==="color"?4.5:3;
  assert.ok(ratio>=required,selector+" "+property+" "+pair+" ratio "+ratio);
  console.log("PASS contrast",selector,property,ratio.toFixed(2));
}

async function visit(path){
  const {loaderId}=await cmd("Page.navigate",{url:origin+path});
  assert.ok(loaderId);
  await until('location.pathname+location.search==='+JSON.stringify(path)+' && !!document.querySelector("#root")');
}
try {
  const {targetId}=await cmd("Target.createTarget",{url:"about:blank"});
  ({sessionId}=await cmd("Target.attachToTarget",{targetId,flatten:true}));
  await cmd("Page.enable");
  await cmd("Page.addScriptToEvaluateOnNewDocument",{source:"("+fixtures.toString()+")()"});
  for(const [width,height] of [[360,640],[360,800],[768,1024],[900,800],[1280,800]]){
    await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<600});
    await visit("/events");
    await until('document.querySelector(".event-tile a")');
    await pause(300);
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".event-tile img[alt$=poster]")].slice(0,2).map(i=>i.loading)'),["eager","lazy"]);
    const list=await evaluate('document.querySelector(".feed-scroll").getBoundingClientRect().height');
    assert.ok(list>100,"No visible event list at "+width);
    const position=await evaluate(`(()=>{
      const list=document.querySelector(".feed-scroll");
      list.scrollTop=268;
      const bounds=list.getBoundingClientRect();
      const link=[...list.querySelectorAll(".event-tile a")].find(a=>{
        const y=a.getBoundingClientRect().top;
        return y>=bounds.top && y<bounds.bottom;
      }) || list.querySelector(".event-tile a");
      const top=list.scrollTop;
      link.click();
      return {top,href:link.href};
    })()`);
    assert.ok(position.top>0);
    assert.match(new URL(position.href).pathname,/^\/events\/[a-f0-9-]{36}$/);
    await until('document.querySelector(".event-focus .pass-form button")');
    assert.ok(await evaluate('document.activeElement.matches(".event-focus h1")'));
    await until('window.transitions.every(t=>t.finished)');
    assert.equal(await evaluate('!!document.querySelector(".shell-locked")'),false);
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
    // Scroll like the user. Scrolling to the very end goes past the form into the footer.
    for (let step=0; step<16; step++) {
      const bottom=await evaluate('document.querySelector(".pass-form button").getBoundingClientRect().bottom');
      if (bottom < height-(width<768?100:12)) break;
      await cmd("Input.dispatchMouseEvent",{type:"mouseWheel",x:Math.floor(width*.65),y:Math.floor(height*.55),deltaX:0,deltaY:180});
      await pause(110);
    }
    const box=await evaluate('(()=>{const b=document.querySelector(".pass-form button"),r=b.getBoundingClientRect();return [r.top,r.bottom,b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))]})()');
    assert.ok(box[0]>=0 && box[1]<=height && box[2],JSON.stringify({width,height,box}));
    console.log("PASS ticket reachable",width,height,box);
    const transitions=await evaluate("window.transitions");
    if(await evaluate("!!document.startViewTransition")){
      assert.equal(transitions.length,1);
      assert.equal(transitions[0].waitsForData,false);
      assert.equal(transitions[0].duration,"0.23s",JSON.stringify(transitions));
    }
    await evaluate("history.back()");
    await until('document.querySelector(".shell-locked .event-tile")');
    await until('window.transitions.every(t=>t.finished)');
    assert.equal(await evaluate('document.querySelector(".feed-scroll").scrollTop'),position.top);
    assert.equal(await evaluate('document.activeElement.href'),position.href);
    const before=await evaluate("window.transitions.length");
    await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await evaluate("document.activeElement.click()");
    await until('document.querySelector(".event-focus")');
    assert.equal(await evaluate("window.transitions.length"),before);
    await evaluate('document.querySelector("[data-return-list]").click()');
    await until('document.querySelector(".feed-scroll")');
    assert.equal(await evaluate('document.querySelector(".feed-scroll").scrollTop'),position.top);
    assert.equal(await evaluate("window.transitions.length"),before);
    await cmd("Emulation.setEmulatedMedia",{features:[]});
    console.log("PASS Back, focus, reduced motion and repeat visit",width);
  }
  const oldStory="eeeeeeee-1111-4222-8333-000000000055";
  await visit("/pulse/"+oldStory+"?ref=example");
  await until('document.querySelector("dialog[open] #pulse-title")?.textContent==="Campus news 55"');
  assert.equal(await evaluate('document.querySelector("link[rel=canonical]").href'),"https://javlin.space/pulse/"+oldStory);
  assert.equal(await evaluate('JSON.parse(document.getElementById("jv-page-jsonld").textContent)["@type"]'),"Article");
  const targeted=await evaluate('window.reads.filter(([table,search])=>table==="pulse_posts"&&new URLSearchParams(search).has("id"))');
  assert.equal(targeted.length,1);
  assert.equal(new URLSearchParams(targeted[0][1]).get("status"),"eq.published");
  await evaluate('document.querySelector(".pulse-reader header button").click()');
  await until('location.pathname==="/pulse" && !document.querySelector("dialog[open]")');
  await evaluate('document.querySelector(".pulse-copy h2 a").click()');
  await until('document.querySelector("dialog[open] #pulse-title")?.textContent==="Campus news 3"');
  assert.equal(await evaluate('window.reads.filter(([table])=>table==="pulse_posts").length'),2);
  await visit("/pulse?post="+oldStory);
  await until('document.querySelector("dialog[open] #pulse-title")?.textContent==="Campus news 55"');
  await visit("/pulse/"+oldStory.slice(0,-1)+"7");
  await until('document.querySelector(".pulse-empty")?.textContent.includes("unavailable")');
  assert.equal(await evaluate('document.querySelector("meta[name=robots]").content.includes("noindex")'),true);
  console.log("PASS older and legacy Pulse links, current feed reuse and unavailable stories");
  const absent=await fetch(origin+"/no-such-page");
  assert.equal(absent.status,404);
  assert.ok((await absent.text()).includes("Page not found"));
  await visit("/no-such-page");
  await until('document.querySelector(".skip-javlin") && document.querySelector(".missing-page h1")');
  assert.equal(await evaluate('document.querySelector("meta[name=robots]").content.includes("noindex")'),true);
  await evaluate('document.querySelector(".missing-page a:last-child").click()');
  await until('document.querySelector(".event-tile a")');
  console.log("PASS unknown address shows recovery links and Events opens");
  assert.equal(await evaluate('document.querySelectorAll("iframe[sandbox]").length'),0);
  await visit("/privacy");
  await until('document.querySelector(".usage-choice button")');
  for (const width of [320,360,768,1280]) {
    await cmd("Emulation.setDeviceMetricsOverride",{width,height:800,deviceScaleFactor:1,mobile:width<600});
    await evaluate('document.querySelectorAll(".privacy-topics details").forEach(node=>node.open=true)');
    await until('document.querySelector(".privacy-retention")?.innerText.includes("kept indefinitely")');
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,"Privacy overflow at "+width);
    const heights=await evaluate('Array.from(document.querySelectorAll(".privacy-topics summary,.usage-choice button"),node=>node.getBoundingClientRect().height)');
    assert.equal(heights.length,9);
    assert.ok(heights.every(h=>h>=44),"Privacy target height at "+width);
    assert.equal(await evaluate('document.querySelector(".privacy-notice a[href^=mailto]").href'),"mailto:hello@javlin.space");
    assert.equal(await evaluate('document.querySelectorAll(".privacy-retention dt").length'),6);
    assert.equal(await evaluate('document.querySelector(".privacy-review").innerText.includes("Nirpendra Singh")'),true);
    assert.equal(await evaluate('document.querySelector(".privacy-review").innerText.includes("grievance officer")'),true);
  }
  console.log("PASS privacy notice and minimum control height at 320, 360, 768 and 1280px");
  await evaluate('document.querySelector(".usage-choice button:first-child").click()');
  await visit("/events");
  await until('document.querySelector(".event-tile a")');
  assert.equal(await evaluate('document.querySelectorAll("iframe[sandbox]").length'),0);
  assert.deepEqual(await evaluate('window.testReports'),[]);
  await visit("/privacy");
  await until('document.querySelector(".usage-choice button[aria-pressed=true]")?.textContent==="Decline"');
  await evaluate('document.querySelector(".usage-choice button:last-child").click()');
  await visit("/events?source=mock-private");
  await until('window.testReports.length');
  const visitReport=await evaluate("window.testReports[0]");
  assert.equal(visitReport.isolated,true);
  assert.equal(visitReport.ref,"");
  assert.equal(visitReport.events.length,1);
  assert.equal(visitReport.events[0][0],"page_view");
  assert.equal(visitReport.events[0][1].page_location,origin+"/events");
  assert.doesNotMatch(JSON.stringify(visitReport),/mock-private|Campus festival|student@|eeeeeeee/);
  await evaluate('document.querySelector("a[href=\'/tickets\']").click()');
  await until('location.pathname==="/tickets" && !document.querySelector("iframe[sandbox]")');
  await visit("/settings");
  await until('document.querySelector(".usage-choice button[aria-pressed=true]")?.textContent==="Allow analytics"');
  assert.equal(await evaluate('window.testReports.length'),0);
  await evaluate('document.querySelector(".usage-choice button:first-child").click()');
  console.log("PASS optional analytics stays off before consent, isolates a public visit and exits on private routes");
  for (const width of [320,768,1280]) {
    await cmd("Emulation.setDeviceMetricsOverride",{width,height:800,deviceScaleFactor:1,mobile:width<600});
    await evaluate('document.querySelector(".delete-request").open=true');
    await until('document.querySelector(".delete-request button")?.offsetHeight>=44');
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
    assert.ok(await evaluate('document.querySelector(".delete-request a").offsetHeight>=44'));
  }
  const draft=new URL(await evaluate('document.querySelector(".delete-request a").href'));
  assert.equal(draft.protocol,"mailto:");
  assert.equal(draft.pathname,"hello@javlin.space");
  assert.match(draft.searchParams.get("subject"),/deletion request/);
  assert.match(draft.searchParams.get("body"),/delete my JAVLIN account/);
  assert.doesNotMatch(decodeURIComponent(draft.href),/student@example|eeeeeeee|test-only|[?&](?:cc|bcc)=/i);
  await evaluate(`Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>window.copiedRequest=text},configurable:true});
    document.querySelector(".delete-request button").click()`);
  await until('document.querySelector(".delete-request [role=status]").innerText.includes("Request copied")');
  assert.equal(await evaluate("window.copiedRequest"),draft.searchParams.get("body"));
  await evaluate('navigator.clipboard.writeText=async()=>{throw Error("Denied")};document.querySelector(".delete-request button").click()');
  await until('document.activeElement.matches(".delete-request textarea")');
  assert.equal(await evaluate('document.activeElement.value'),draft.searchParams.get("body").replaceAll("\r",""));
  console.log("PASS private deletion email draft and copy fallback without sending or deleting anything");
  await visit("/events?retry-events");
  await until('document.querySelector(".event-empty[role=alert]")?.textContent.includes("temporarily unavailable")');
  await evaluate('document.querySelector("#events-search").focus()');
  await cmd("Input.insertText",{text:"festival 14"});
  await evaluate('document.querySelector(".event-empty button").click()');
  await until('document.querySelector(".event-empty[role=alert]")?.textContent.includes("couldn’t load")');
  await evaluate('document.querySelector(".event-empty button").click()');
  await until('document.querySelector(".event-tile")');
  assert.deepEqual(await evaluate('[document.querySelector("#events-search").value,document.querySelectorAll(".event-tile").length,window.reads.filter(([t])=>t==="events").length]'),["festival 14",1,3]);
  console.log("PASS event retry makes fresh reads and keeps the current search");
  await visit("/privacy");
  await until('document.querySelector(".usage-choice button:last-child")');
  await evaluate('document.querySelector(".usage-choice button:last-child").click()');
  await visit("/events?event=eeeeeeee-1111-4222-8333-000000000002");
  await until("window.testReports.length===1");
  await until('document.querySelector(".event-focus .pass-form")');
  assert.equal(await evaluate('document.querySelector(".event-focus h1").textContent'),"Campus festival 2");
  assert.equal(await evaluate('window.reads.filter(([table])=>table==="events").length'),1);
  assert.equal(await evaluate('document.querySelector("link[rel=canonical]").href'),"https://javlin.space/events/eeeeeeee-1111-4222-8333-000000000002");
  assert.match(await evaluate("document.title"),/Campus festival 2/);
  console.log("PASS direct event link and canonical on legacy links");

  const ticketRead=await evaluate('window.reads.find(([table])=>table==="event_passes")');
  assert.equal(ticketRead[3],"no-store");
  const params=new URLSearchParams(ticketRead[1]);
  assert.equal(params.get("holder"),"eq.eeeeeeee-1111-4222-8333-000000000099");
  assert.equal(params.get("event_id"),"eq.eeeeeeee-1111-4222-8333-000000000002");
  assert.equal(params.get("select"),"token,event_id,attendee,used,summary");
  await evaluate(`(()=>{
    const form=document.querySelector("form.pass-form");
    form.elements.name.value="Example Student";
    form.elements.q0.value="Sample College";
    form.elements.q1.value="student@example.test";
    const files=new DataTransfer();
    files.items.add(new File(["%PDF-1.7"],"attachment.pdf",{type:"application/pdf"}));
    form.elements.q2.files=files.files;
    form.requestSubmit();
  })()`);
  await until('document.activeElement.name==="shareEvent" && document.activeElement.getAttribute("aria-invalid")==="true"');
  assert.equal(await evaluate('!!(window.uploads||window.registration)'),false);
  assert.ok(await evaluate('document.querySelector(".event-permission").textContent.includes("Student Society")'));
  await evaluate('document.querySelector("[name=shareEvent]").click()');
  await evaluate(`(()=>{
    const name=document.querySelector(".pass-form [name=name]");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(name,"Revised Student");
    name.dispatchEvent(new Event("input",{bubbles:true}));
  })()`);
  assert.equal(await evaluate('document.querySelector("[name=shareEvent]").checked'),false);
  await evaluate('document.querySelector("[name=shareEvent]").click()');
  await evaluate(`(()=>{
    const form=document.querySelector("form.pass-form");
    form.requestSubmit(); form.requestSubmit();
  })()`);
  await until('document.querySelector("form.pass-form button")?.textContent==="Check ticket"');
  assert.equal(await evaluate('document.querySelector("form.pass-form [name=q0]").value'),"Sample College");
  assert.equal(await evaluate("window.registration.fields[0]"),"Sample College");
  assert.equal(await evaluate("window.testReports.at(-1).events.length"),1);
  assert.match(await evaluate("window.registration.fields[2]"),/^eeeeeeee-1111-4222-8333-000000000099\/eeeeeeee-1111-4222-8333-000000000002\//);
  await evaluate('window.cannotConfirm=false; document.querySelector("form.pass-form button").click()');
  await until('document.querySelector(".event-focus .pass svg")');
  assert.equal(await evaluate('window.reads.filter(([table])=>table==="event_gate").length'),1);
  assert.equal(await evaluate("window.uploads"),1);
  console.log("PASS lost registration response recovered without a second submission or upload");

  assert.equal(await evaluate('document.activeElement.classList.contains("pass")'),true);
  await until("window.testReports.at(-1).events.length===2");
  const afterConfirmation=await evaluate("window.testReports.at(-1).events");
  assert.deepEqual(afterConfirmation.map(e=>e[0]),["page_view","event_registration_complete"]);
  assert.deepEqual(Object.keys(afterConfirmation[1][1]).sort(),["page_location","page_referrer","page_title","send_to"]);
  assert.doesNotMatch(JSON.stringify(afterConfirmation),/example|eeeeeeee|student|attachment|mock event|sample college|ticket|token/i);
  await evaluate(`document.querySelector('a[href="/tickets"]').click()`);
  await until('location.pathname==="/tickets" && document.querySelector(".pass svg")');
  await evaluate('history.back()');
  await until('document.querySelector(".event-focus .pass svg") && window.testReports.length>=3');
  assert.deepEqual(await evaluate("window.testReports.at(-1).events.map(e=>e[0])"),["page_view"]);
  await evaluate(`localStorage.removeItem("javlin.usage.v1");
    window.dispatchEvent(new StorageEvent("storage",{key:"javlin.usage.v1"}))`);
  await until('!document.querySelector("iframe[sandbox]")');
  console.log("PASS ticket confirmation counted once after recovery, no personal fields, no replay on revisit");
  await cmd("Emulation.setDeviceMetricsOverride",{width:320,height:710,deviceScaleFactor:1,mobile:true});
  const longEvent="/events?event=eeeeeeee-1111-4222-8333-000000000002&long=1";
  await visit(longEvent);
  await until('document.querySelector(".ticket-entry")');
  assert.equal(await evaluate('Object.keys(sessionStorage).some(k=>k.startsWith("javlin.form."))'),false);
  await contrast(".ticket-field input","borderTopColor");
  await contrast(".ticket-field label");
  await contrast(".ticket-entry button[type=submit]");
  await contrast(".ticket-entry .draft-choice small");
  const advance=()=>evaluate('document.querySelector(".ticket-entry [type=submit]").click()');
  await advance();
  await until('document.activeElement.name==="name" && document.activeElement.getAttribute("aria-invalid")==="true"');
  await contrast(".ticket-field .field-problem");
  await contrast(".ticket-field input","borderTopColor");
  assert.ok(await evaluate('document.getElementById(document.activeElement.getAttribute("aria-describedby")).textContent.includes("Fill")'));
  await evaluate(`(()=>{
    const inputs=document.querySelector(".ticket-entry").elements;
    inputs.name.value="Example Student";
    inputs.q0.value="Example College";
    inputs.q1.value="mistake";
    const f=new DataTransfer();
    f.items.add(new File(["%PDF-1.7"],"sample.pdf",{type:"application/pdf"}));
    inputs.q2.files=f.files;
  })()`);
  await advance();
  await until('document.activeElement.name==="q1"');
  await evaluate('document.querySelector(".draft-choice input").click()');
  await visit(longEvent+"&refresh=1");
  await until('document.querySelector(".ticket-entry")');
  assert.deepEqual(await evaluate(`(()=>{
    const f=document.querySelector(".ticket-entry").elements;
    return [f.name.value,f.q0.value,f.q1.value,f.q2.files.length];
  })()`),["Example Student","Example College","",0]);
  await evaluate(`(()=>{
    const f=document.querySelector(".ticket-entry").elements;
    f.q1.value="test@example.test";
    const data=new DataTransfer();
    data.items.add(new File(["%PDF-1.7"],"sample.pdf",{type:"application/pdf"}));
    f.q2.files=data.files;
  })()`);
  await advance();
  await until('document.querySelector(".ticket-heading progress").value===2');
  await evaluate('document.querySelector("[name=q3]").value="Physics"');
  await advance();
  await until('document.querySelector(".ticket-review")?.textContent.includes("sample.pdf")');
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true);
  await evaluate('document.querySelector("[name=shareEvent]").click()');
  await evaluate('document.querySelector(".ticket-actions [type=button]").click()');
  await until('document.querySelector("[name=q3]").offsetWidth>0');
  assert.equal(await evaluate('document.querySelector("[name=q3]").value'),"Physics");
  await advance();
  await until('document.querySelector(".ticket-review")');
  await evaluate('document.querySelector(".ticket-review button").click()');
  await until('document.activeElement.name==="name"');
  assert.equal(await evaluate('document.querySelector("[name=q2]").files[0].name'),"sample.pdf");
  await advance();
  await until('document.querySelector(".ticket-heading progress").value===2');
  await advance();
  await until('document.querySelector(".ticket-review")');
  assert.equal(await evaluate('!!(window.uploads||window.registration)'),false);
  assert.equal(await evaluate('document.querySelector("[name=shareEvent]").checked'),false);
  await evaluate('document.querySelector("[name=shareEvent]").click()');
  await advance();
  await until('document.querySelector(".ticket-entry [type=submit]")?.textContent==="Check ticket"');
  assert.equal(await evaluate('window.uploads'),1);
  assert.equal(await evaluate('window.registration.fields[3]'),"Physics");
  assert.equal(await evaluate('window.registration.fields[4]'),"");
  await evaluate('window.cannotConfirm=false; document.querySelector(".ticket-entry [type=submit]").click()');
  await until('document.querySelector(".event-focus .pass svg") && !Object.keys(sessionStorage).some(k=>k.startsWith("javlin.form."))');
  assert.deepEqual(await evaluate("window.testReports"),[]);
  console.log("PASS opt-in ticket draft restores name and college only, cleared on confirmation");
  console.log("PASS ticket validation, focus, review, Back, file retention and one upload at 320px");

  await visit("/admin");
  await until('document.querySelector(".jv-admin")');
  await evaluate('location.hash="events"');
  await until('document.querySelector(".pass-form select[aria-label]")?.options.length>1');
  const chooseEvent=i=>evaluate(`(()=>{
    const el=document.querySelector(".pass-form select[aria-label]");
    el.selectedIndex=${i}; el.dispatchEvent(new Event("change",{bubbles:true}));
  })()`);
  await chooseEvent(1);
  await until('document.querySelector(".pass-form details")');
  const queries=async()=> (await evaluate('window.reads.filter(([table])=>table==="event_passes")')).map(([,q])=>new URLSearchParams(q));
  assert.equal((await queries()).length,0);
  await evaluate('document.querySelector(".pass-form details summary").click()');
  await until('document.querySelectorAll(".pass-form details details").length===50');
  const [roster]=await queries();
  assert.equal(roster.get("select"),"holder,attendee,used");
  assert.equal(roster.get("limit"),"51");
  await evaluate('document.querySelector(".pass-form details button").click()');
  await until('document.querySelectorAll(".pass-form details details").length===51');
  assert.equal((await queries()).length,2);
  await evaluate('document.querySelector(".pass-form details details summary").click()');
  await until('document.querySelector(".pass-form").innerText.includes("Sample College")');
  const answer=(await queries())[2];
  assert.equal(answer.get("select"),"answers");
  assert.equal(answer.get("event_id"),roster.get("event_id"));
  assert.equal(answer.get("holder"),"eq.eeeeeeee-1111-4222-8333-000000000400");
  await chooseEvent(2);
  await until('!document.querySelector(".pass-form details details")');
  assert.equal((await queries()).length,3);
  console.log("PASS scoped student tickets, paginated admin list and on-demand answers without QR tokens");

  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await visit("/");
  await until('document.querySelector(".trend-card a[href*=event]") && document.querySelector(".discover-strip a[href*=event]")');
  assert.equal(await evaluate('window.reads.filter(([table])=>table==="homepage_animations").length'),0);
  await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await until('document.querySelector(`img[title="Sample decoration"]`)');
  await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await until('!document.querySelector(`img[title="Sample decoration"]`)');
  await cmd("Emulation.setEmulatedMedia",{features:[]});
  await until('document.querySelector(`img[title="Sample decoration"]`)?.complete');
  assert.equal(await evaluate('window.reads.filter(([table])=>table==="homepage_animations").length'),1);
  console.log("PASS reduced motion at load and on preference change without refetching");
  const mail=await evaluate(`(()=>{
    const box=document.querySelector(".desk-mail").getBoundingClientRect();
    return {x:box.x+box.width/2,y:box.y+box.height/2};
  })()`);
  await cmd("Input.dispatchMouseEvent",{type:"mouseMoved",...mail});
  await until('document.querySelector(".control-hint:not([hidden])")?.textContent==="Messages"');
  await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape"});
  await until('document.querySelector(".control-hint").hidden');
  await evaluate('document.querySelector(".desk-mail").focus()');
  await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
  await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
  await until('document.activeElement.matches("[data-notice-bell]") && document.querySelector(".control-hint:not([hidden])")?.textContent.startsWith("Notifications")');
  await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape"});
  assert.ok(await evaluate('document.querySelector(".control-hint").hidden && document.activeElement.matches("[data-notice-bell]")'));
  console.log("PASS icon hints on pointer, keyboard focus and Escape without losing focus");

  // This build has no Firebase key. Guests should never load either optional SDK.
  assert.deepEqual(await evaluate('performance.getEntriesByType("resource").filter(r=>/firebase|messaging|analytics/i.test(r.name)).map(r=>r.name)'),[]);
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".trend-card .trend__poster img")].slice(0,2).map(i=>i.loading)'),["eager","lazy"]);
  const home=await evaluate("window.reads");
  assert.equal(home.filter(([table])=>table==="events").length,1,JSON.stringify(home));
  assert.equal(home.filter(([table,,method])=>table==="opportunities" && method==="HEAD").length,0);
  const homepageQueries=table=>home.filter(([t])=>t===table).map(([,search])=>new URLSearchParams(search));
  const previews=homepageQueries("opportunities");
  assert.equal(previews.length,5);
  assert.ok(previews.every(q=>q.has("or") && q.get("limit")===(q.has("featured")?"20":"12")));
  const [directory]=homepageQueries("colleges");
  assert.equal(directory.get("limit"),"12");
  assert.equal(directory.get("select"),"id,slug,name,campus,location");
  console.log("PASS one shared event feed and no hidden section counts on Home");

  await cmd("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  try {
    await visit("/dashboard");
    await until('document.querySelector("main [role=status]")?.textContent.includes("Loading page") && document.querySelector("footer")');
    assert.ok(await evaluate('document.querySelector("footer").getBoundingClientRect().top >= innerHeight'));
    console.log("PASS footer stays below the fold while the desktop dashboard downloads");
  } finally { releaseDashboard(); }
  await until('document.querySelector(".dv-card--requests")?.textContent.includes("Peer 1")');
  const checkDashboardReads = async () => {
    const reads=await evaluate('window.reads.filter(([table])=>table==="user").length');
    // Includes the auth provider, preferences and navigation as well as the dashboard.
    assert.ok(reads>0 && reads<=5,"Expected at most 5 session checks, got "+reads);
    console.log("PASS fresh dashboard session checks",reads);
  };
  await checkDashboardReads();
  const collegeFields = await evaluate('window.reads.find(([table])=>table==="colleges")[1]');
  const profileDirectory = new URLSearchParams(collegeFields);
  assert.equal(profileDirectory.has("limit"),false);
  assert.equal(profileDirectory.get("select"),"id,slug,name,campus,location,popular_courses,categories,college_type");
  await evaluate('document.querySelector("[role=tab][aria-selected=true]").focus()');
  for (const [key,tab] of [["ArrowLeft","connected"],["ArrowRight","received"],["End","connected"],["Home","received"],["ArrowRight","sent"]]) {
    await cmd("Input.dispatchKeyEvent",{type:"keyDown",key});
    await cmd("Input.dispatchKeyEvent",{type:"keyUp",key});
    await until('document.activeElement.id==="connection-tab-'+tab+'"');
    assert.ok(await evaluate('document.activeElement.matches("[aria-selected=true]") && [...document.querySelectorAll(".dv-seg button")].filter(b=>b.tabIndex===0).length===1 && document.querySelector("#connection-results").getAttribute("aria-labelledby")===document.activeElement.id'));
  }
  console.log("PASS keyboard switching and linked connection panels");
  for(const index of [0,1,2]){
    await evaluate('document.querySelectorAll(".dv-card--requests [role=tab]")['+index+'].click()');
    await until('document.querySelector(".dv-card--requests").textContent.includes("Peer '+(index+1)+'")');
  }
  assert.equal(await evaluate('window.reads.filter(([table])=>table==="student_connections").length'),1);
  console.log("PASS one connections read for incoming, outgoing and accepted peers");
  await until('document.querySelector(".dv-card--saved .dv-item")');
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".dv-card--saved .dv-item b")].map(n=>n.textContent)'),
    ["Listing 6","Listing 5","No longer available"]);
  const batches=await evaluate('window.reads.filter(([table,search])=>table==="opportunities"&&new URLSearchParams(search).has("id"))');
  assert.equal(batches.length,1);
  assert.equal(new URLSearchParams(batches[0][1]).get("id").split(",").length,6);
  console.log("PASS six saves in one read with original order and unavailable row");
  for (const width of [320,360,390,768,1280]){
    await cmd("Emulation.setDeviceMetricsOverride",{width,height:800,deviceScaleFactor:1,mobile:width<600});
    // Crossing 1024px replaces the entire dashboard shell. Wait for the new
    // route so the old phone button cannot disappear between reads.
    await visit("/dashboard?layout="+width);
    await until('document.querySelector(".account-phone") && document.querySelector(".dv-card--requests")?.textContent.includes("Peer 1")');
    const undersized=await evaluate(`(()=>{
      const phone=document.querySelector(".account-phone"),box=phone.getBoundingClientRect();
      const card=phone.closest(".account-strip").getBoundingClientRect();
      const clipped=box.x<card.x || box.right>card.right+1 || phone.scrollWidth>phone.clientWidth+1;
      const targets=[...document.querySelectorAll(".account-phone,.student-shortcuts a,.account-links>*,.account-switch,.account-stats a,.dash-v2__title+a,.dv-seg__btn,.dash-quick-add,.dash-add-row .dash-acc__head,.dv-card__link,.nav-control,.desk-mail,.home-rail nav a")].filter(t=>t.getClientRects().length);
      return [clipped,document.documentElement.scrollWidth>innerWidth+1,targets.filter(t=>t.offsetHeight<44||t.offsetWidth<44).map(t=>t.className)];
    })()`);
    assert.deepEqual(undersized,[false,false,[]],"Dashboard "+width+" "+JSON.stringify(undersized));
  }
  console.log("PASS dashboard mobile-number prompt and shortcuts at 320, 360, 390, 768 and 1280px");
  await cmd("Emulation.setDeviceMetricsOverride",{width:360,height:800,deviceScaleFactor:1,mobile:true});
  await visit("/dashboard?new-user");
  await until('document.querySelector("#setup-name")');
  await evaluate('document.querySelector(".setup-primary").click()');
  await until('document.activeElement.id==="setup-name" && document.activeElement.getAttribute("aria-describedby")==="setup-error"');
  await contrast(".setup-entry","outlineColor");
  await contrast("#setup-error");
  await contrast(".setup-primary");
  await cmd("Input.insertText",{text:"Example Student"});
  await evaluate('document.querySelector(".setup-primary").click()');
  await until('document.querySelector("#setup-college")');
  await evaluate('document.querySelector(".setup-later summary").click();document.querySelector(".setup-later button").click()');
  await until('location.pathname==="/"');
  await visit("/dashboard?new-user&resume");
  await until('document.querySelector("#setup-college")');
  await evaluate('document.querySelector(".setup-secondary").click()');
  await until('document.querySelector("#setup-name")?.value==="Example Student"');
  await evaluate('document.querySelector(".setup-later summary").click();document.querySelector(".setup-later button:last-child").click()');
  await until('location.pathname==="/" && !Object.keys(sessionStorage).some(k=>k.startsWith("javlin.form."))');
  console.log("PASS new profile error focus, finish later, resume correct step and discard");
  await visit("/admin/assessments");
  await until('document.querySelector(".ax-paper-row .ax-primary")');
  await evaluate('document.querySelector(".ax-paper-row .ax-primary").click()');
  await until('document.querySelector("button.ax-row.ax-card")');
  const rosterReads=async()=>evaluate('window.adminReads.filter(([op])=>op==="roster").map(([,q])=>q.search)');
  await evaluate(`(()=>{
    const input=document.querySelector("input[aria-label^='Search attempts']");
    window.offlineRoster=true;
    for(const text of ["M","Mo","Mock"]){
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,text);
      input.dispatchEvent(new Event("input",{bubbles:true}));
    }
  })()`);
  await until('document.querySelector(".ax [role=alert] button")');
  assert.deepEqual(await rosterReads(),["","Mock"]);
  await evaluate('window.offlineRoster=false; document.querySelector(".ax [role=alert] button").click()');
  await until('document.querySelector("button.ax-row.ax-card")');
  assert.equal(await evaluate('document.querySelector("input[type=search]").value'),"Mock");
  await evaluate('document.querySelector("button.ax-row.ax-card").click()');
  await until('document.querySelector(".ax-card textarea")');
  await evaluate(`(()=>{
    const set=(el,value)=>{
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,value);
      el.dispatchEvent(new Event("input",{bubbles:true}));
    };
    set(document.querySelector(".ax-review input"),"7");
    set(document.querySelector(".ax-card textarea"),"Unsaved notes");
  })()`);
  await evaluate('document.querySelector(".ax-card button[aria-busy]").click()');
  await until('document.body.innerText.includes("Recovered 1 file.") && document.body.innerText.includes("video-0")');
  assert.equal(await evaluate('document.querySelector(".ax-card textarea").value'),"Unsaved notes");
  assert.equal(await evaluate('document.querySelector(".ax-review input").value'),"7");
  assert.equal(await evaluate('window.reads.filter(([table])=>table==="assessment-media").length'),1);
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
  assert.deepEqual(await rosterReads(),["","Mock","Mock"]);
  console.log("PASS one debounced roster search, retry and zero roster reads while grading");
  console.log("PASS admin recovers one recording at 360px without losing unsaved marks or notes");
  await visit("/dashboard?widget-test");
  await until('document.body.innerText.includes("couldn’t load assessment updates")');
  await until('document.querySelector(".dv-card--requests")?.textContent.includes("Peer 1")');
  await checkDashboardReads();
  await evaluate('setTimeout(()=>document.querySelector("section[role=alert] button").click(),30)');
  await until('document.body.innerText.includes("Test interview")');
  assert.equal(await evaluate('window.reads.filter(([t])=>t==="student_connections").length'),1);
  console.log("PASS a failed assessment widget can retry without unmounting the dashboard");

  await visit("/apply/eeeeeeee-1111-4222-8333-000000000011");
  await until('[...document.querySelectorAll("main button")].some(el=>el.textContent==="Continue"&&!el.disabled)');
  await evaluate('[...document.querySelectorAll("main button")].find(el=>el.textContent==="Continue").click()');
  await until('document.querySelector("#apply-submit")');
  assert.ok(await evaluate('document.querySelector("#apply-share").labels[0].textContent.includes("Learning Lab")'));
  await evaluate('document.querySelector("#apply-submit").click()');
  await until('document.activeElement.id==="apply-share" && document.querySelector("#apply-share-error")');
  assert.equal(await evaluate('window.reads.some(([t])=>t==="submit_internship_application")'),false);
  await evaluate('document.querySelector("#apply-share").click()');
  await until('!document.querySelector("#apply-share-error")');
  await evaluate('[...document.querySelectorAll("main button")].find(el=>el.textContent==="Change").click()');
  await until('document.querySelector("section[aria-label=\'Choose a resume\']")');
  await evaluate('[...document.querySelectorAll("main button")].find(el=>el.textContent==="Continue").click()');
  await until('document.querySelector("#apply-share")');
  assert.equal(await evaluate('document.querySelector("#apply-share").checked'),false);
  await evaluate('document.querySelector("#apply-share").click()');
  await evaluate('document.querySelector("#apply-submit").click()');
  await until('document.body.innerText.includes("Application submitted")');
  assert.equal(await evaluate('window.submission.p_share_phone'),false);
  assert.equal(await evaluate('window.reads.filter(([t])=>t==="submit_internship_application").length'),1);
  console.log("PASS consent precedes event uploads and internship submissions with phone sharing off");

  await cmd("Network.enable");
  await cmd("Network.setCacheDisabled",{cacheDisabled:true});
  await cmd("Network.setBlockedURLs",{urls:["*/assets/EventsPage-*.js"]});
  await visit("/events");
  await until('document.body.innerText.includes("couldn’t load this page")');
  assert.ok(await evaluate('document.querySelector("section[role=alert]").innerText.includes("Reload page")'));
  await cmd("Network.setBlockedURLs",{urls:[]});
  await evaluate('setTimeout(()=>document.querySelector("section[role=alert] button").click(),30)');
  await until('document.querySelector(".event-tile a")');
  console.log("PASS failed page bundle has a working reload action");
  let first;
  for (const message of ["Invalid login credentials","Email not confirmed","User not found"]) {
    await authForm("login",message);
    await until('document.querySelector("form [role=alert]")');
    if (!first) await contrast("#login-email","borderTopColor");
    const state=await evaluate('document.querySelector("#login-email").form.innerText');
    assert.match(state,/Resend confirmation email/);
    first ??= state;
    assert.equal(state,first);
  }
  for(const message of ["","User not found"]) {
    await authForm("reset",message);
    await until('document.body.innerText.includes("If an account exists for")');
  }
  for(const message of ["","User already registered"]){
    await authForm("signup",message);
    await until('document.body.innerText.includes("Check your email") && !document.querySelector("#signup-email")');
  }
  console.log("PASS matching sign-in, recovery and pending signup screens");
  await cmd("Emulation.setDeviceMetricsOverride",{width:320,height:710,deviceScaleFactor:1,mobile:true});
  await visit("/signup");
  await until('document.querySelector("#signup-adult")');
  await evaluate('document.querySelector(".auth-method button:last-child").click()');
  await until('document.querySelector("#signup-account-phone")');
  await evaluate(`(()=>{
    for(const [id,v] of [["signup-account-phone","9000000001"],["signup-password","example-only"]]){
      const el=document.getElementById(id);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,v);
      el.dispatchEvent(new Event("input",{bubbles:true}));
    }
    document.querySelector("#signup-adult").form.requestSubmit();
  })()`);
  await until('document.activeElement.id==="signup-adult" && document.querySelector("#signup-adult-error")');
  assert.equal(await evaluate('window.reads.some(([k])=>k==="signup")'),false);
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
  await evaluate('document.querySelector("#signup-adult").click()');
  await evaluate('document.querySelector("#signup-adult").form.requestSubmit()');
  await until('window.reads.some(([k])=>k==="signup")');
  console.log("PASS age confirmation before phone or email signup, including keyboard error focus");
} finally {
  const closed=new Promise(resolve=>browser.once("close",resolve));
  browser.kill();
  if(browser.exitCode===null && browser.signalCode===null) await closed;
  server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:3});
}
