import test from "node:test";
import assert from "node:assert/strict";
import {sectionLocation,detailPath,checkedDetailPath} from "../src/lib/detailRoute.ts";
import {publicImage,eventPage} from "../src/lib/seo.ts";

const id="eeeeeeee-1111-4222-8333-000000000002";
test("Public detail routes keep their section, support old links and never copy private queries",()=>{
  for(const [path,key] of [["/events","event"],["/pulse","post"]]){
    const view=sectionLocation(path+"/"+id,"?ref=mobile&"+key+"=ignored");
    assert.equal(view.path,path);
    assert.equal(new URLSearchParams(view.search).get(key),id);
    assert.equal(detailPath(view.path,view.search),path+"/"+id);
    assert.equal(detailPath(path,"?"+key+"="+id+"&token=private#more"),path+"/"+id);
    assert.equal(detailPath(path,"?"+key+"=../private"),path);
    for(const tail of ["/missing","/"+id+"/more"])assert.equal(sectionLocation(path+tail,"").path,path+tail);
  }
  assert.throws(()=>checkedDetailPath("events","../private"));
  assert.equal(detailPath("/login","?event="+id),"/login");
});

test("Events only describe a place when the venue, city and start time are known",()=>{
  const event={id,title:"Careers day",organizer:"Example",city:"Delhi",startsAt:"2099-03-15T09:00:00Z"};
  assert.equal(eventPage(event).schema.mainEntity,undefined);
  const page=eventPage({...event,venue:"Main Hall",description:"A".repeat(200)});
  assert.equal(page.schema.mainEntity?.location.name,"Main Hall");
  assert.ok(page.description.length<=160);
  assert.equal(page.schema.url,"https://javlin.space/events/"+id);
});

test("Social cards exclude signed or invalid images and retain public campus photos",()=>{
  for(const url of ["https://","http://images.example/a.png","https://example.test/object/sign/uploads/1",
    "https://example.test/poster.png?token=example","https://example.test/i?X-Amz-Signature=test","/campuses/../private"])
    assert.equal(publicImage(url),"https://javlin.space/brand/javlin-share.png");
  assert.equal(publicImage("/campuses/abc.webp"),"https://javlin.space/campuses/abc.webp");
  assert.equal(publicImage("https://images.example/a.png#hidden"),"https://images.example/a.png");
});
