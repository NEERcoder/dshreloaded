import {test} from "node:test";
import assert from "node:assert/strict";
import {readDraft,saveDraft,forgetDraft,keepDraftsFor} from "../src/lib/tabDraft.ts";

test("draft opt-in is restricted by account, event, lifetime and an explicit field list",()=>{
  const m=new Map<string,string>();
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{
    get length(){return m.size;}, key:(i:number)=>[...m.keys()][i],
    getItem:(name:string)=>m.get(name)??null, setItem:(name:string,data:string)=>m.set(name,data),
    removeItem:(name:string)=>m.delete(name)
  }});
  try {
    assert.equal(readDraft("a","event-1"),null);
    const fields={fullName:"Alex",phone:"private",gender:"private",email:"private",file:"private",answers:["private"]};
    assert.equal(saveDraft("a","event-1",fields),true);
    assert.ok(![...m.values()].join("").includes("private"));
    assert.deepEqual(readDraft("a","event-1"),{fullName:"Alex"});
    assert.equal(readDraft("a","event-2"),null);
    assert.equal(readDraft("b","event-1"),null);
    const k=[...m.keys()][0];
    m.set(k,JSON.stringify({expires:Date.now()-1,values:fields}));
    assert.equal(readDraft("a","event-1"),null);
    saveDraft("a","event-2",fields);
    saveDraft("b","profile",fields);
    keepDraftsFor("b");
    assert.equal(m.size,1);
    assert.deepEqual(readDraft("b","profile"),{fullName:"Alex"});
    forgetDraft("b","profile");
    assert.equal(m.size,0);
    saveDraft("b","event-1",fields);
    m.set("unrelated","keep");
    keepDraftsFor(null);
    assert.deepEqual([...m.keys()],["unrelated"]);
    Object.defineProperty(globalThis,"sessionStorage",{configurable:true,get(){throw Error("Blocked");}});
    assert.equal(readDraft("b","profile"),null);
    assert.equal(saveDraft("b","profile",fields),false);
  } finally { Reflect.deleteProperty(globalThis,"sessionStorage"); }
});
