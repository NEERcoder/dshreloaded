import test from "node:test";
import assert from "node:assert/strict";
import { edgeFixture } from "./edge-fixture.mjs";

const session = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=example";
const jpeg = new Uint8Array([255,216,255,224,0,16,74,70,73,70,0,1,1,0,0,1,0,1,0,0,255,217]);
function mediaFixture(location = session, options = {}) {
  const operations = [], requests = [];
  const client = {
    auth: {getUser: async () => ({data:{user:{id:"test-user"}}})},
    async rpc(name, args) {
      if (name === "is_admin") return {data:!!options.admin};
      operations.push(args.p_op);
      if (args.p_op === "reserve") return {data:{student:"Demo",group:"Internships",folder:"Sample"}};
      if (args.p_op === "view") return {data:{file:"example-file",mime:"image/jpeg"}};
      return {data:true};
    },
  };
  const {handler,logs} = edgeFixture("assessment-media", {
    createClient: () => client,
    async fetch(url, init) {
      requests.push({url,method:init.method,redirect:init.redirect,bounded:!!init.signal});
      if (options.timeout) throw new DOMException("fixture", "TimeoutError");
      if (url === "https://oauth2.googleapis.com/token") return Response.json({access_token:"test-only"});
      if (url.includes("?alt=media")) return new Response(jpeg);
      if (!init.method) return Response.json({files:[{id:"demo"}]});
      if (init.method === "POST") return new Response(null, {headers:location ? {location} : {}});
      if (init.method === "PUT" && url === session) return Response.json({id:"example-file"});
      throw Error("Unexpected provider call");
    },
  });
  const send = async ({action="upload",bytes=jpeg,type="image/jpeg",slot="photo-0"}={}) => {
    const form = new FormData();
    form.set("action",action);
    form.set("attempt","11111111-1111-4111-8111-111111111111");
    form.set("device","22222222-2222-4222-8222-222222222222");
    form.set("slot",slot);
    if (action==="upload") form.set("file", new Blob([bytes],{type}),"capture");
    return handler(new Request("https://example.test/media",{method:"POST",headers:{authorization:"Bearer demo"},body:form}));
  };
  return {handler, send, requests, operations, logs};
}

test("a Drive upload uses a bounded, redirect-free session and commits once",async()=>{
  const m=mediaFixture();
  assert.equal((await m.send()).status,200);
  assert.deepEqual(m.operations,["reserve","complete"]);
  assert.ok(m.requests.every(r=>r.redirect==="error" && r.bounded));
  assert.equal(m.requests.filter(r=>r.method==="PUT").length,1);
});

test("missing or unexpected session destinations never receive a file",async()=>{
  for (const url of [null,"invalid",session.replace("https:","http:"),session.replace(".com/",".com.example.test/"),
    session.replace("www.","user@www."),session.replace(".com/",".com:9443/"),session.replace("/upload/","/other/"),session.split("?")[0]]) {
    const m=mediaFixture(url);
    const response=await m.send();
    assert.equal(response.status,503);
    assert.equal(m.requests.some(r=>r.method==="PUT"),false);
    assert.deepEqual(m.operations,["reserve","abort"]);
    assert.doesNotMatch(await response.text(),/test-only|example\.test/);
  }
});

test("provider failure releases the slot and playback still requires admin rights",async()=>{
  const m=mediaFixture(session,{timeout:true});
  assert.equal((await m.send()).status,503);
  assert.deepEqual(m.operations,["reserve","abort"]);
  const student=mediaFixture();
  assert.equal((await student.send({action:"view"})).status,403);
  assert.equal(student.requests.length,0);
  const admin=mediaFixture(session,{admin:true});
  const file=await admin.send({action:"view"});
  assert.equal(file.status,200);
  assert.equal(file.headers.get("cache-control"),"no-store");
  assert.equal(file.headers.get("x-content-type-options"),"nosniff");
});

test("unsupported, mislabelled and oversized media never reserve a slot or call Drive",async()=>{
  const m=mediaFixture();
  for (const input of [
    {type:"image/jpeg",bytes:new Uint8Array(32)},
    {type:"image/jpeg",bytes:jpeg.slice(0,-2)},
    {type:"audio/mp4",bytes:jpeg,slot:"audio-0"},
    {type:"video/webm",bytes:jpeg,slot:"video-0"},
    {type:"audio/ogg",bytes:jpeg,slot:"audio-0"},
    {slot:"invalid-1"}, {slot:"photo-00"}, {bytes:new Uint8Array(600001)},
  ]) {
    assert.ok([400,415].includes((await m.send(input)).status));
  }
  const large = new Request("https://example.test/media",{method:"POST",body:"x".repeat(2049),
    headers:{"content-type":"application/json"}});
  assert.equal((await m.handler(large)).status,413);
  assert.deepEqual(m.requests,[]);
  assert.deepEqual(m.operations,[]);
});

test("recognizes the WebM, MP4 and Ogg container headers used by MediaRecorder",async()=>{
  const m=mediaFixture();
  for(const [type,header] of [
    ["video/mp4","\x00\x00\x00\x14ftypisom\x00\x00\x00\x00mp42"],
    ["audio/mp4","\x00\x00\x00\x14ftypM4A \x00\x00\x00\x00isom"],
    ["audio/ogg","OggS\x00"+"\x00".repeat(23)+"OpusHead"],
    ["video/webm","\x1a\x45\xdf\xa3\x9f\x42\x82\x84webm"],
    ["audio/webm","\x1a\x45\xdf\xa3\x9f\x42\x82\x84webm"]
  ]){
    const slot=type.split("/")[0]+"-0";
    assert.equal((await m.send({type,slot,bytes:Buffer.from(header,"latin1")})).status,200);
  }
});
