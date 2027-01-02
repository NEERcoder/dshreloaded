import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readChoice,usageChoice,chooseUsage,subscribeChoice,choiceKey} from "../src/lib/usageChoice.ts";

test("The base page, generated HTML and startup never load Google tracking scripts",()=>{
  for(const path of ["index.html","dist/index.html","dist/404.html","dist/login.html","src/main.tsx","src/lib/firebase.ts"]){
    assert.doesNotMatch(readFileSync(path,"utf8"),/googletagmanager|gtag\(|dataLayer|firebase\/analytics|getAnalytics\(/i,path);
  }
  assert.doesNotMatch(readFileSync("public/_headers","utf8"),/sha256-SADd6/);
});

test("Only explicit opt-in enables analytics. Failed storage and unknown values stay off",()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const data=new Map<string,string>();
  let blocked=false;
  const storage={
    getItem:(k:string)=>data.get(k)??null,
    setItem:(k:string,v:string)=>{if(blocked)throw Error("full");data.set(k,v);},
    removeItem:(k:string)=>data.delete(k),
  };
  const seen:string[]=[];
  const stop=subscribeChoice(()=>seen.push(usageChoice()));
  try{
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:storage});
    assert.equal(readChoice(),"unset");
    data.set(choiceKey,"unknown");
    assert.equal(readChoice(),"unset");
    chooseUsage("allow");chooseUsage("allow");
    assert.equal(readChoice(),"allow");
    chooseUsage("decline");
    assert.equal(readChoice(),"decline");
    blocked=true;
    chooseUsage("allow");
    assert.equal(usageChoice(),"unavailable");
    assert.equal(readChoice(),"unset");
    assert.deepEqual(seen,["allow","decline","unavailable"]);
  }finally{
    stop();
    if(original)Object.defineProperty(globalThis,"localStorage",original);
    else Reflect.deleteProperty(globalThis,"localStorage");
  }
});

import {publicSection} from "../src/lib/measurement.ts";
test("The measurement allowlist fails closed for private, unknown and unsanitised paths",()=>{
  for(const path of ["/settings","/login","/signup","/tickets","/applications","/assessment/attempt",
    "/admin","/messages","/dashboard","/circle","/circle/profile","/privacy","/events?event=example",
    "/events/private","/pulse#query","/teams/target","/explore/college","/opportunities/uuid","/unknown"]){
    assert.equal(publicSection(path),null,path);
  }
  assert.equal(publicSection("/"),"home");
  assert.equal(publicSection("/events"),"events");
  assert.equal(publicSection("/opportunities/internships"),"internships");
});

import {beginTicketCount,installTicketCounter} from "../src/lib/ticketMetric.ts";
test("A confirmation counts once with continuous consent, never after withdrawal or navigation",()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const storage=new Map<string,string>();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)
  }});
  let n=0;
  let stop=installTicketCounter(()=>{n++;});
  try{
    chooseUsage("decline");
    assert.equal(beginTicketCount(),undefined);
    chooseUsage("allow");
    const confirm=beginTicketCount();
    assert.equal(n,0);
    confirm?.();confirm?.();
    assert.equal(n,1);
    const pending=beginTicketCount();
    chooseUsage("decline");
    pending?.();
    chooseUsage("allow");
    pending?.();
    assert.equal(n,1);
    stop();
    chooseUsage("allow");
    assert.equal(beginTicketCount(),undefined);
    stop=installTicketCounter(()=>{throw Error("Blocked");});
    pending?.();
    assert.doesNotThrow(()=>beginTicketCount()?.());
    assert.equal(n,1);
  }finally{
    stop();
    if(original)Object.defineProperty(globalThis,"localStorage",original);
    else Reflect.deleteProperty(globalThis,"localStorage");
  }
});

import {privacySections,privacyContact,privacyReview,retentionSchedule} from "../src/lib/privacyNotice.ts";
test("Static privacy and terms identify the operator, age rule and review status",()=>{
  const html=readFileSync("dist/privacy.html","utf8");
  for(const section of privacySections)assert.ok(html.includes(section.title),section.title);
  for(const item of ["Draft for review","Google Analytics is off","Google Drive","Tally","QR code","hello@javlin.space",
    "Nirpendra Singh","grievance officer","48 hours","at least 18","outside India","within 30 days",
    "never sell","unrelated marketing without your consent","explicitly agree","never use assessment recordings to train AI",
    "withdraw consent","manually",privacyReview,privacyContact])
    assert.ok(html.includes(item),item);
  const terms=readFileSync("src/pages/TermsPage.tsx","utf8");
  assert.match(terms,/Nirpendra Singh/);
  assert.match(terms,/at least 18/);
  assert.doesNotMatch(terms+html,/REGISTERED\/NOTICE ADDRESS|VERIFY ELIGIBILITY|LEGAL ENTITY NAME|parental or guardian/);
});

test("Event and team expiry are separate from direct messages and saved résumés",()=>{
  const html=readFileSync("dist/privacy.html","utf8");
  assert.equal(retentionSchedule.length,6);
  for(const [record,rule] of retentionSchedule) assert.ok(html.includes("<dt>"+record+"</dt><dd>"+rule+"</dd>"));
  const rules=Object.fromEntries(retentionSchedule);
  assert.match(rules["Event answers and uploaded event documents"],/15 days after the event ends/);
  assert.match(rules["Temporary team messages"],/competition ends.*15 more days/);
  assert.match(rules["Direct messages"],/indefinitely/);
  assert.doesNotMatch(rules["Direct messages"],/15 days/);
  assert.match(rules["Saved résumés"],/delete.*close your account/);
  assert.match(rules["Assessment photos, audio and video"],/15 days.*reserves/);
});
