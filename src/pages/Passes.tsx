import {beginTicketCount} from "../lib/ticketMetric";
import {forgetDraft} from "../lib/tabDraft";
import {useState,useEffect,useRef} from "react";
import EventRegistrationForm from "../components/EventRegistrationForm";
import {QRCodeSVG} from "qrcode.react";
import {supabase} from "../lib/supabase";
import {useAuth} from "../context/AuthContext";
import {Link} from "../lib/router";
import type {EventRecord} from "../lib/eventsAccess";
import EventResponses from "../components/admin/EventResponses";
import SectionBoundary from "../components/SectionBoundary";
import PageShell from "../components/PageShell";
export type Question={label:string,type:string,required:boolean};
type Pass={token:string;event_id:string;attendee:string;used:string;summary:{title:string;org:string;logo:string;venue:string;start:string}};
const db=supabase!;
function Ticket({p}:{p:Pass}){
 const e=p.summary;
 return <article className="pass" tabIndex={-1} aria-label={`Ticket for ${e.title}, ${p.attendee}`}><header>{e.logo&&<img src={e.logo} alt=""/>}<div><small>JAVLIN / {e.org}</small><h2>{e.title}</h2></div></header>
 <b>{p.attendee}</b><div>{e.start&&new Date(e.start).toLocaleString("en-IN")} · {e.venue}</div>
 {p.used?<strong>Checked in</strong>:<><QRCodeSVG value={p.token} size={210} marginSize={4}/><small>Single entry · Keep this code private</small></>}</article>
}
export default function Passes({event}:{event?:EventRecord}){
 const {user}=useAuth();
 const body=user
   ? <OwnedPasses key={user.id+":"+event?.id} holder={user.id} event={event}/>
   : <Link className="btn-primary" href={"/login?next="+encodeURIComponent(location.pathname+location.search)}>Sign in for tickets</Link>;
 return event?body:<PageShell title="My tickets | JAVLIN" noIndex><div className="student-tools"><h1>My tickets</h1>{body}</div></PageShell>
}
function readTickets(holder:string,eventId?:string){
 const query=db.from("event_passes").select("token,event_id,attendee,used,summary").eq("holder",holder);
 return eventId?query.eq("event_id",eventId):query.order("issued",{ascending:false});
}
function OwnedPasses({holder,event}:{holder:string;event?:EventRecord}){
 const [list,set]=useState<Pass[]>(),[error,say]=useState(""),[busy,wait]=useState(false),[rev,reload]=useState(0);
 const [checkOnly,check]=useState(false);
 const pending=useRef(false);
 const issued=useRef(false);
 const count=useRef<ReturnType<typeof beginTicketCount>>();
 useEffect(()=>{
   if (!list?.length) return;
   for (const item of list) forgetDraft(holder,`event-${item.event_id}`);
   if (!issued.current) return;
   issued.current=false;
   count.current?.();
   count.current=undefined;
   const pass=document.querySelector<HTMLElement>(".event-focus .pass");
   pass?.focus({preventScroll:true});
   pass?.scrollIntoView({block:"center",behavior:"instant"});
 },[list,holder]);
 const uploads=useRef(new WeakMap<File,string>());
 const active=useRef(false);
 useEffect(()=>{
   active.current=true;
   return ()=>{active.current=false};
 },[]);
 useEffect(()=>{
   const controller=new AbortController();
   void readTickets(holder,event?.id).abortSignal(controller.signal).then(({error,data})=>{
     if(controller.signal.aborted)return;
     if(error)say("Couldn’t load tickets.");
     else set(data as Pass[]);
   });
   return ()=>controller.abort();
 },[holder,event?.id,rev]);
 if(!list)return error?<p role="alert">{error} <button type="button" onClick={()=>{say("");reload(n=>n+1)}}>Retry</button></p>:<p role="status">Checking tickets…</p>;
 if(!event)return <div className="pass-grid">{list.length?list.map(p=><Ticket key={p.token} p={p}/>):<Link href="/events">Explore free events →</Link>}</div>;
 const ticket=list.find(p=>p.event_id===event.id);
 if(ticket)return <Ticket p={ticket}/>;
 return <EventRegistrationForm owner={holder} eventId={event.id} organizer={event.organizer} questions={event.questions??[]} busy={busy} checking={checkOnly}
   error={error} clearError={()=>say("")} register={async form=>{
   if(pending.current)return;
   pending.current=true;
   wait(true);
   say("");
   let confirming=checkOnly;
   try{
     if(!checkOnly){
       count.current=beginTicketCount();
       const values=(event.questions||[]).map((_,i)=>form.get("q"+i));
       for(const value of values){
         if(value instanceof File && value.size>5242880){
           say("Each file must be 5 MB or smaller.");
           return;
         }
       }
       const fields:string[]=[];
       for(const value of values){
         if(!active.current)return;
         if(value instanceof File && value.size){
           let path=uploads.current.get(value);
           if(!path){
             path=holder+"/"+event.id+"/"+crypto.randomUUID();
             const result=await db.storage.from("event-docs").upload(path,value,{cacheControl:"0"});
             if(result.error){
               say("Upload failed. Check your connection and try again. Your answers are still here.");
               return;
             }
             uploads.current.set(value,path);
           }
           fields.push(path);
         }else fields.push(typeof value==="string"?value:"");
       }
       if(!active.current)return;
       confirming=true;
       const result=await db.rpc("event_gate",{ev:event.id,person:form.get("name"),fields})
         .abortSignal(AbortSignal.timeout?.(20000) ?? new AbortController().signal);
       if(result.error && result.status>=400 && result.status<500 && result.status!==408){
         say(result.error.message==="Registration closed" ? "Registration closed."
           : "Couldn’t register. Check your answers and try again.");
         return;
       }
     }
     // The write may have succeeded even if its response never arrived.
     // Only read back the existing ticket. Never automatically replay a submission.
     if(!active.current)return;
     const result=await readTickets(holder,event.id)
       .abortSignal(AbortSignal.timeout?.(15000) ?? new AbortController().signal);
     if(result.error)throw Error();
     check(false);
     if(result.data.some(item=>item.event_id===event.id && item.token)){issued.current=true;set(result.data as Pass[]);}
     else say("No ticket found yet. Your answers are still here. Try again.");
   }catch{
     check(confirming);
     say(confirming ? "We couldn’t confirm your ticket. Check again when you’re online."
       : "Couldn’t upload your file. Check your connection and try again.");
   }finally{
     pending.current=false;
     wait(false);
   }
 }}/>;
}
export function Gate({events}:{events:EventRecord[]}){
 const [id,select]=useState(""),[running,start]=useState(false),[note,say]=useState(""),[rev,refresh]=useState(0);
 const video=useRef<HTMLVideoElement>(null);
 const status=events.find(event=>event.id===id)?.status;
 const canScan=status==="published"||status==="closed";
 useEffect(()=>{if(!canScan){start(false);say("")}},[canScan]);
 useEffect(()=>{
 if(!running||!id||!canScan)return;
 let live=true,stream:MediaStream|undefined,timer=0;
 const stop=()=>stream?.getTracks().forEach(t=>t.stop());
 async function scan(){
 try{
 const decode=(await import("jsqr")).default;
 if(!live)return;
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}}});
 if(!live)return stop();
 const v=video.current!;v.srcObject=stream;await v.play();
 const c=document.createElement("canvas"),ctx=c.getContext("2d",{willReadFrequently:true})!;
 c.width=640;c.height=Math.round(640*v.videoHeight/v.videoWidth);
 async function tick(){
 if(!live)return;
 ctx.drawImage(v,0,0,c.width,c.height);
 const code=decode(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height);
 if(!code){timer=window.setTimeout(tick,220);return}
 stop();
 if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(code.data)){say("Invalid QR");start(false);return}
 say("Verifying…");
 const r=await db.rpc("event_gate",{ev:id,scan:code.data});
 if(live){say(r.error?"Not confirmed. Check the entry list.":r.data);start(false);refresh(n=>n+1)}
 }
 await tick();
 }catch{if(live){say("Camera unavailable. Allow camera access and retry.");start(false)}}
 }
 void scan();return()=>{live=false;clearTimeout(timer);stop()}
 },[running,id,canScan]);
 return <section className="pass-form"><h3>Event check-in</h3><select aria-label="Event to scan" value={id} disabled={running} onChange={e=>{select(e.target.value);say("")}}><option value="">Choose an event</option>{events.map(e=><option key={e.id} value={e.id}>{e.title}{e.status==="archived"?" · Archived":e.status==="draft"?" · Draft":""}</option>)}</select>
 {id&&<>{canScan
   ? <button className="btn-primary" onClick={()=>{say("");start(!running)}}>{running?"Stop camera":"Scan one ticket"}</button>
   : <p>Check-in is off. You can still review existing registrations.</p>}
 {canScan&&running&&<video muted playsInline ref={video}/>}<strong role="status" style={{color:note.startsWith("Admit")?"green":"#ad1632"}}>{note}</strong>
 <SectionBoundary key={id} area="registration responses"><EventResponses eventId={id} revision={rev}/></SectionBoundary></>}
 </section>
}
