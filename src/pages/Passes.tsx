import {useState,useEffect,useRef} from "react";
import {QRCodeSVG} from "qrcode.react";
import {supabase} from "../lib/supabase";
import {useAuth} from "../context/AuthContext";
import {Link} from "../lib/router";
import type {EventRecord} from "../lib/eventsAccess";
import PageShell from "../components/PageShell";
export type Question={label:string,type:string,required:boolean};
type Pass={token:string;event_id:string;attendee:string;used:string;summary:{title:string;org:string;logo:string;venue:string;start:string};answers:(Question&{value:string})[]};
const db=supabase!;
function Ticket({p}:{p:Pass}){
 const e=p.summary;
 return <article className="pass"><header>{e.logo&&<img src={e.logo} alt=""/>}<div><small>JAVLIN / {e.org}</small><h2>{e.title}</h2></div></header>
 <b>{p.attendee}</b><div>{e.start&&new Date(e.start).toLocaleString("en-IN")} · {e.venue}</div>
 {p.used?<strong>Checked in</strong>:<><QRCodeSVG value={p.token} size={210} marginSize={4}/><small>Single entry · Keep this code private</small></>}</article>
}
export default function Passes({event}:{event?:EventRecord}){
 const {user}=useAuth(),[list,set]=useState<Pass[]>(),[error,say]=useState(""),[busy,wait]=useState(false),[rev,reload]=useState(0);
 useEffect(()=>{let active=true;set(undefined);if(user)void db.from("event_passes").select("*").eq("holder",user.id).order("issued",{ascending:false}).then(r=>{if(active)r.error?say("Couldn’t load tickets. Refresh to retry."):set(r.data as Pass[])});return()=>{active=false}},[user?.id,rev]);
 const ticket=list?.find(p=>p.event_id===event?.id);
 const body=!user?<Link className="btn-primary" href={"/login?next="+encodeURIComponent(location.pathname+location.search)}>Sign in for tickets</Link>:!list?<p>{error||"Checking tickets…"}</p>:!event?<div className="pass-grid">{list.length?list.map(p=><Ticket key={p.token} p={p}/>):<Link href="/events">Explore free events →</Link>}</div>:ticket?<Ticket p={ticket}/>:<form className="pass-form" onSubmit={async e=>{
 e.preventDefault();if(busy)return;const form=new FormData(e.currentTarget);wait(true);say("");
 try{
 const fields=[];
 for(const [i] of (event.questions||[]).entries()){
 const f=form.get("q"+i);
 if(f instanceof File && f.size){
 if(f.size>5242880)throw Error("Files must be under 5 MB.");
 const path=user.id+"/"+event.id+"/"+crypto.randomUUID();
 const r=await db.storage.from("event-docs").upload(path,f);if(r.error)throw Error("Upload failed. Use a PDF, JPG or PNG up to 5 MB.");fields.push(path);
 }else fields.push(typeof f==="string"?f:"");
 }
 const r=await db.rpc("event_gate",{ev:event.id,person:form.get("name"),fields});
 if(r.error)throw Error(r.error.message==="Registration closed"?r.error.message:"Couldn’t confirm registration. Check My tickets before retrying.");
 reload(n=>n+1);
 }catch(e){say((e as Error).message)}finally{wait(false)}
 }}>
 <h3>Free admission</h3><label>Full name<input required name="name" autoComplete="name" maxLength={100} pattern=".*\S.*"/></label>
 {event.questions?.map((q,i)=><label key={i}>{q.label}{!q.required&&" (optional)"}<input name={"q"+i} type={q.type} required={q.required} maxLength={1500} accept=".jpg,.jpeg,.png,.pdf"/>{q.type==="file"&&"PDF, JPG or PNG · 5 MB max"}</label>)}
 <small>JAVLIN admins can review your details and uploads for event entry.</small>
 <button className="btn-primary" disabled={busy}>{busy?"Issuing…":"Get free ticket"}</button><p role="alert">{error}</p></form>;
 return event?body:<PageShell title="My tickets | JAVLIN" noIndex><div className="student-tools"><h1>My tickets</h1>{body}</div></PageShell>
}
export function Gate({events}:{events:EventRecord[]}){
 const [id,select]=useState(""),[running,start]=useState(false),[note,say]=useState(""),[list,set]=useState<Pass[]>([]),[rev,refresh]=useState(0);
 const video=useRef<HTMLVideoElement>(null);
 const status=events.find(event=>event.id===id)?.status;
 const canScan=status==="published"||status==="closed";
 useEffect(()=>{if(!canScan){start(false);say("")}},[canScan]);
 useEffect(()=>{let live=true;set([]);if(id)void db.from("event_passes").select("*").eq("event_id",id).then(r=>{if(live)r.error?say("Couldn’t load registrations"):set(r.data as Pass[])});return()=>{live=false}},[id,rev]);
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
 <details><summary>{list.length} registrations loaded</summary>{list.map(p=><details key={p.token}><summary>{p.attendee} · {p.used?"Checked in":"Issued"}</summary>{p.answers.map((a,i)=><p key={i}>{a.label} · {a.type==="file"&&a.value?<button onClick={async()=>{const r=await db.storage.from("event-docs").download(a.value);if(r.data){const link=document.createElement("a");link.href=URL.createObjectURL(r.data);link.download="attachment."+ (r.data.type.split("/")[1]||"bin");link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}else say("Download failed")}}>Download file</button>:a.value}</p>)}</details>)}</details></>}
 </section>
}
