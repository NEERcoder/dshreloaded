import test from "node:test";
import assert from "node:assert/strict";
import * as logic from "../supabase/functions/send-push-notification/logic.ts";
import { edgeFixture } from "./edge-fixture.mjs";

function fixture(result) {
  let calls = 0;
  const client = {
    auth:{getUser:async()=>({data:{user:{id:"test-user"}}})},
    from:()=>({select:()=>({eq:()=>({gte:async()=>result})})}),
  };
  const {handler,logs}=edgeFixture("send-push-notification",{
    extras:logic, createClient:()=>client,
    env:{FIREBASE_SERVICE_ACCOUNT:JSON.stringify({client_email:"test@example.test",private_key:"invalid"})},
    fetch:async()=>{calls++;throw Error("No network");}
  });
  const send=(origin,method="POST")=>handler(new Request("https://example.test/push",{
    method, headers:{origin,authorization:"Bearer fixture"},
    body:method==="POST"?JSON.stringify({kind:"connection",event:"connection_request",connectionId:"11111111-1111-4111-8111-111111111111"}):undefined
  }));
  return {send,logs,providerCalls:()=>calls};
}

test("push allows JAVLIN preflights and blocks unrecognized browser origins",async()=>{
  const m=fixture({});
  const origin="https://javlin.space";
  const preflight=await m.send(origin,"OPTIONS");
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("access-control-allow-origin"),origin);
  const rejected=await m.send("https://example.test");
  assert.equal(rejected.status,403);
  assert.equal(rejected.headers.get("access-control-allow-origin"),null);
  assert.equal(m.providerCalls(),0);
});

test("a missing delivery ledger fails closed, and throttled responses advertise a wait",async()=>{
  const unavailable=fixture({data:null,error:{message:"PRIVATE_MARKER"}});
  const response=await unavailable.send("https://javlin.space");
  assert.equal(response.status,503);
  assert.doesNotMatch(await response.text(),/PRIVATE_MARKER/);
  assert.equal(unavailable.providerCalls(),0);
  const limited=fixture({data:Array.from({length:60},(_,i)=>({delivery_key:"key-"+i}))});
  const blocked=await limited.send("https://javlin.space");
  assert.equal(blocked.status,429);
  assert.equal(blocked.headers.get("retry-after"),"3600");
  assert.equal(blocked.headers.get("cache-control"),"no-store");
  assert.equal(limited.providerCalls(),0);
});
