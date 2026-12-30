// Isolated browser smoke test. Use npm install --no-save playwright-core@1.51.1 @sparticuz/chromium@133.0.0
import {createServer} from "vite";
import chromium from "@sparticuz/chromium";
import {chromium as browser} from "playwright-core";
import assert from "node:assert/strict";

process.env.VITE_SUPABASE_URL="https://mock.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY="mock";
const uid="11111111-1111-4111-8111-111111111111";
const id="22222222-2222-4222-8222-222222222222";
const team="33333333-3333-4333-8333-333333333333";
const user={id:uid,email:"test@example.test",user_metadata:{}};
const person={userId:uid,fullName:"Neha Malik",email:user.email,phone:"0000000000",course:"English",yearOfStudy:2,collegeName:"Hindu College"};
const other={userId:team,fullName:"Shaun Singh",collegeName:"Ramjas College",connected:true,seeking:true,captain:true};
const comp={id,title:"Design Sprint",category:"competition",organization:"Design Club",status:"published",team_formation_enabled:true,min_team_size:3,max_team_size:3,featured:true,rounds:[{id:"round",title:"Quiz",phase:"live"}]};
const server=await createServer({server:{host:"127.0.0.1",port:5198},logLevel:"error"});
await server.listen();
const origin=server.resolvedUrls.local[0].replace(/\/$/,"");
const b=await browser.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:true});
try{
 const p=await b.newPage({bypassCSP:true});
 p.setDefaultTimeout(16000);
 let reg={},action={},sent=false,consent=false,errors=[];
 p.on("pageerror",e=>errors.push(e.message.slice(0,160)));
 await p.route("**/*",async r=>{
  const u=new URL(r.request().url()),path=u.pathname;
  if(u.origin===origin){
   if(path==="/src/lib/supabase.ts"){
    const response=await r.fetch();
    return r.fulfill({response,body:(await response.text()).split("//# sourceMappingURL")[0]+"\nconst u="+JSON.stringify(user)+";supabase.auth.getUser=async()=>({data:{user:u}});supabase.auth.getSession=async()=>({data:{session:{user:u}}});supabase.auth.onAuthStateChange=()=>({data:{}});supabase.channel=()=>({on(){return this},subscribe(){}});supabase.removeChannel=async()=>{};"});
   }
   return r.continue();
  }
  let json=[];
  if(path.endsWith("/opportunities"))json=[comp];
  if(path.endsWith("/competition_registrations") && reg.registrationId)json=[{id:reg.registrationId,competition_id:id,status:reg.status,registration_type:"team",team_id:team,competition_round_entries:[],opportunities:comp}];
  if(path.endsWith("/rpc/competition_actions"))json={[id]:action};
  if(path.endsWith("/rpc/my_competition_registration"))json=reg;
  if(path.endsWith("/rpc/competition_room")){
   const x=r.request().postDataJSON();
   if(x.op==="consent")consent=true;
   if(x.op==="create")reg={registrationId:id,status:"incomplete",registrationType:"team",teamName:x.value,memberCount:1,captain:true,teamId:team};
   if(x.op==="invite")sent=true;
   json=x.op==="profile"?person:["browse","read"].includes(x.op)?{
     members:[{...person,captain:true}],teams:[{id:team,name:"Blue team",members:[other]}],
     code:"JAVLIN-ABCDE",requests:[],candidates:[other],invites:sent?[{...other,status:"Pending"}]:[]
    }:true;
  }
  if(path.endsWith("/rpc/assessment_student"))json={id,title:"Design Sprint Test",kind:"quiz",duration:120,count:2,opens:"2025-01-01",closes:"2099-01-01",now:"2026-01-02",settings:{instructions:"",photos:0,audio:0,extra:0},questions:[]};
  return r.fulfill({json,headers:{"Access-Control-Allow-Origin":"*"}});
 });
 const click=async s=>p.locator(s).first().click();
 const btn=async name=>p.getByRole("button",{name,exact:true}).first().click();
 async function fits(){
   const sizes=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll(".entry-panel,.entry-tiles,.entry-columns,.discover-nav")].map(e=>[e.clientWidth,e.scrollWidth]));
   console.log("checked widths",JSON.stringify(sizes));assert(sizes.every(([w,s])=>s<=w+1));
 }
 try{
  for(const width of [390,320,1366]){
   await p.setViewportSize({width,height:840});
   reg={};action={};sent=false;consent=false;
   await p.goto(origin+"/opportunities/"+id,{waitUntil:"domcontentloaded"});
   await click(".opp-action");
   await p.locator(".entry-review").waitFor();
   assert(await p.locator(".entry-review .entry-wide").isDisabled());
   await click(".entry-review input");await btn("Continue");await btn("Join a team");
   await btn("View members");assert(consent);await fits();
   await click("dialog:last-of-type .entry-id button");await p.locator(".folio").waitFor();await fits();
   await p.keyboard.press("Escape");await p.locator(".folio").waitFor({state:"detached"});
   assert.equal(await p.locator("dialog[open]").count(),2);
   await p.keyboard.press("Escape");await p.locator("dialog[open]").nth(1).waitFor({state:"detached"});
   await btn("Create a team");
   await p.getByPlaceholder("Enter team name").fill("Our team");
   await btn("Create team & add members");await p.locator(".entry-columns").waitFor();
   assert((await p.locator(".entry-panel").innerText()).includes("Add 2 more members"));
   await fits();await btn("Invite");await p.locator(".entry-players").getByText("Invited",{exact:true}).first().waitFor();await btn("Invites sent");
   await p.getByText("Pending",{exact:true}).waitFor();await btn("Share code");
   assert.equal(await p.locator(".entry-code input").inputValue(),"JAVLIN-ABCDE");
   await btn("Close registration");
   reg.memberCount=3;reg.status="registered";action={round:1,paper:id,locked:true};
   await p.evaluate(()=>window.dispatchEvent(new Event("entry-change")));
   await p.locator(".opp-action",{hasText:"Play round 1"}).click();
   await p.locator(".entry-test .ax-banner").waitFor();
   await btn("Back to competition");
   await p.locator(".entry-state").waitFor();
   assert.equal(await p.getByText("Disband team",{exact:true}).count(),0);
   await btn("Close registration");
   assert.equal(new URL(p.url()).pathname,"/opportunities/"+id);
   console.log("PASS competition flow",width);
   await p.goto(origin,{waitUntil:"domcontentloaded"});
   await p.locator(".preview-category").first().waitFor();assert.equal(await p.locator(".preview-category").count(),6);
   await p.locator(".preview-category").nth(1).locator(".discover-strip article").first().waitFor();
   await fits();
   if(width<768){
     await click(".mobile-section-bar button");
     for(const n of [2,4,1]){
       await click("#explore-sheet a:nth-child("+n+")");
       await p.waitForTimeout(600);assert(await p.locator("#explore-sheet").isVisible());
     }
     await click(".mobile-section-bar a[href='/circle']");
     // The closed sheet is inert to taps immediately. CSS keeps it painted
     // during its return animation, before display:none takes effect.
     const sheet=p.locator("#explore-sheet");
     assert.equal(await sheet.evaluate(node=>node.hidden),true);
     assert.equal(await sheet.evaluate(node=>getComputedStyle(node).pointerEvents),"none");
     await sheet.waitFor({state:"hidden",timeout:1500});
   }
   console.log("PASS explore",width);
   reg={};action={};sent=false;consent=false;
   await p.goto(origin+"/opportunities/competitions",{waitUntil:"domcontentloaded"});
   await click(".entry-trigger");
   await click(".entry-review input");await btn("Continue");await btn("Create a team");
   await p.getByPlaceholder("Enter team name").fill("New captains");
   await btn("Create team & add members");
   await p.locator(".entry-trigger[data-progress=incomplete]").first().waitFor();
   await p.locator(".entry-columns").waitFor();await fits();
   await btn("Close registration");
   console.log("PASS listing registration",width);
  }
  assert.deepEqual(errors,[]);
 }catch(e){
   console.log("browser failure",JSON.stringify(errors), (await p.locator("body").innerText()).slice(-500),await p.locator("dialog").allInnerTexts());
   throw e;
 }
}finally{await b.close();await server.close();}
