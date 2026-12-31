import test from "node:test";
import assert from "node:assert/strict";
import { edgeFixture } from "./edge-fixture.mjs";

const session = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=example";
const jpeg = new Uint8Array([255,216,255,224,0,16,74,70,73,70,0,1,1,0,0,1,0,1,0,0,255,217]);
function mediaFixture(location = session, options = {}) {
  const operations = [], requests = [];
  let pending=null, stored=options.stored||null, done=false;
  const client = {
    auth: {getUser: async () => ({data:{user:{id:"test-user"}}})},
    async rpc(name, args) {
      if (name === "is_admin") return {data:!!options.admin};
      operations.push(args.p_op);
      const data = args.p_data;
      if (args.p_op === "pending_v2")return {data:options.items||[]};
      if (args.p_op === "recover_v2")return {data:data.file===stored.id};
      if (args.p_op === "reserve_v2") return {data:done?{done:true}:{
        student:"Demo",group:"Internships",folder:"Sample",pending:pending||options.pending,
        bytes:data.bytes,mime:data.mime,can_upload:!options.expired
      }};
      if (args.p_op === "bind_v2") {
        if(options.bindFails)return {error:{code:"offline"}};
        pending = data.file;
        return {data:options.race?{existing:"other-id"}:{bound:pending}};
      }
      if (args.p_op === "complete_v2") {
        if(!stored || data.file!==pending || options.conflict)return {data:false};
        if(options.offline)return {error:{code:"offline"}};
        const lose = !done && options.lostCommit;
        done=true;
        return lose?{error:{code:"offline"}}:{data:true};
      }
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
      if (url.includes("/generateIds?")) return Response.json({ids:["example-file"]});
      if (url.includes("?fields=id,size,mimeType,trashed")){
        if (!stored) return new Response(null,{status:404});
        return Response.json({...stored,...options.metadata});
      }
      if (!init.method) return Response.json({files:[{id:"demo"}]});
      if (init.method==="POST" && JSON.parse(init.body).id!==pending) throw Error("Unexpected ID");
      if (init.method === "POST") return new Response(null, {headers:location ? {location} : {}});
      if (init.method === "PUT" && url === session) {
        stored={id:pending,size:String(init.body.size),mimeType:init.body.type.split(";")[0],trashed:false};
        if(options.lostDrive)throw Error("Dropped after upload");
        return Response.json(stored);
      }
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
  assert.deepEqual(m.operations,["reserve_v2","bind_v2","complete_v2"]);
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
    assert.deepEqual(m.operations,["reserve_v2","bind_v2"]);
    assert.doesNotMatch(await response.text(),/test-only|example\.test/);
  }
});

test("provider failure sends no bytes and playback still requires admin rights",async()=>{
  const m=mediaFixture(session,{timeout:true});
  assert.equal((await m.send()).status,503);
  assert.deepEqual(m.operations,["reserve_v2"]);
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

test("a lost Drive or database reply never deletes the committed file",async()=>{
  for(const config of [{lostDrive:true},{lostCommit:true},{lostDrive:true,lostCommit:true}]){
    const m=mediaFixture(session,config);
    const response=await m.send();
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{ok:true});
    assert.equal((await m.send()).status,200);
    assert.equal(m.requests.filter(r=>r.method==="PUT").length,1);
    assert.ok(!m.requests.some(r=>r.method==="DELETE"));
    assert.equal(m.operations.filter(op=>op==="complete_v2").length,config.lostCommit?2:1);
    assert.doesNotMatch(JSON.stringify(m.logs),/example-file|test-only|capture|test-user/);
  }
});

test("after a longer outage the same file is verified without resending any bytes",async()=>{
  const options={offline:true};
  const m=mediaFixture(session,options);
  assert.equal((await m.send()).status,503);
  assert.equal(m.operations.filter(op=>op==="complete_v2").length,3);
  options.offline=false;
  options.expired=true;
  assert.equal((await m.send()).status,200);
  assert.equal(m.requests.filter(r=>r.method==="PUT").length,1);
  assert.ok(!m.requests.some(r=>r.method==="DELETE"));
});

test("mismatched or trashed files, stale slots and failed bindings cannot be marked saved",async()=>{
  for(const metadata of [{trashed:true},{mimeType:"audio/ogg"},{size:"0"},{id:"other-id"}]){
    const m=mediaFixture(session,{metadata,lostDrive:true});
    assert.equal((await m.send()).status,503);
    assert.ok(!m.operations.includes("complete_v2"));
  }
  for(const config of [{expired:true,pending:"missing"},{race:true},{bindFails:true}]){
    const m=mediaFixture(session,config);
    assert.ok([409,503].includes((await m.send()).status));
    assert.ok(!m.requests.some(r=>r.method==="PUT"||r.method==="DELETE"));
  }
  const conflict=mediaFixture(session,{conflict:true});
  assert.equal((await conflict.send()).status,503);
  assert.equal(conflict.operations.filter(op=>op==="complete_v2").length,1);
  assert.ok(!conflict.requests.some(r=>r.method==="DELETE"));
});

test("only admins can reconcile unexpired, verified files without exposing Drive IDs",async()=>{
  const student=mediaFixture();
  assert.equal((await student.send({action:"recover"})).status,403);
  assert.deepEqual(student.operations,[]);
  assert.deepEqual(student.requests,[]);
  const id="example-file", mime="image/jpeg";
  const m=mediaFixture(session,{admin:true,stored:{id,mimeType:mime,trashed:false,size:"42"},
    items:[{slot:"photo-1",file:id,mime,bytes:42}]});
  const response=await m.send({action:"recover",slot:"photo-2"});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{recovered:["photo-1"],remaining:0});
  assert.deepEqual(m.operations,["pending_v2","recover_v2"]);
  assert.ok(m.requests.every(r=>!r.url.includes("alt=media")&&r.method!=="DELETE"));
  const missing=mediaFixture(session,{admin:true,items:[{slot:"photo-1",file:id,mime,bytes:42}]});
  assert.deepEqual(await (await missing.send({action:"recover"})).json(),{recovered:[],remaining:1});
  assert.deepEqual(missing.operations,["pending_v2"]);
});
