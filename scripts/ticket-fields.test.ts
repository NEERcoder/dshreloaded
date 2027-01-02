import {test} from "node:test";
import assert from "node:assert/strict";
import {ticketFields,ticketProblem} from "../src/lib/ticketFields.ts";

test("tie every ticket answer to its original index and a supported input",()=>{
  const [name,q0,q1]=ticketFields([{label:"College",type:"hidden",required:true},{label:"Email",type:"email",required:false}]);
  assert.equal(q0.name,"q0");
  assert.equal(q0.type,"text");
  assert.equal(q1.name,"q1");
  assert.ok(ticketProblem(name,"  "));
  assert.equal(ticketProblem(q1,""),"");
  assert.match(ticketProblem(q1,"xyz",true),/email/);
});
test("distinguish absent, empty, unsupported, oversized and valid event attachments",()=>{
  const q={type:"file",label:"Attachment",required:true};
  assert.ok(ticketProblem(q,null));
  assert.equal(ticketProblem({...q,required:false},new File([],"")),"");
  assert.match(ticketProblem(q,new File([],"empty.pdf")),/empty/);
  assert.match(ticketProblem(q,new File(["xx"],"x.txt")),/PDF/);
  assert.match(ticketProblem(q,new File([new Uint8Array(5242881)],"x.png")),/5 MB/);
  assert.equal(ticketProblem(q,new File(["%PDF-1.7"],"x.pdf",{type:"application/pdf"})),"");
});
