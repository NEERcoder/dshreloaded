import {useEffect,useRef,useState} from "react";
import {supabase} from "../lib/supabase";
import {cue} from "../lib/feedback";
import {Link} from "../lib/router";
import {StudentAvatar} from "../components/circle/StudentCard";

type Room={id:string;kind:"team"|"direct";title:string;subtitle:string;photo:string|null;peer?:string;latest?:number;preview?:string;mine?:boolean};
type Line={id:number;name:string;body:string;mine:boolean;sent:string};
async function rpc<T>(action:string,room?:string,message?:string,older?:number){
 const result=await supabase?.rpc("student_chat",{action,room:room||null,message:message||null,older:older||null});
 if(!result||result.error)throw Error(result?.error?.message);
 return result.data as T;
}
function Thread({room:r,back,refresh}:{room:Room;back:()=>void;refresh:()=>void}){
 const [lines,set]=useState<Line[]>([]),[draft,type]=useState(""),[emoji,show]=useState(false);
 const [error,report]=useState(""),[busy,wait]=useState(false),[more,canLoad]=useState(false);
 const list=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 const mounted=useRef(true);
 function merge(data:Line[],scroll=false){
  if(!mounted.current)return;
  const el=list.current;
  const bottom=scroll||!el||el.scrollHeight-el.scrollTop-el.clientHeight<65;
  set(old=>Array.from(new Map([...old,...data].map(l=>[l.id,l])).values()).sort((a,b)=>a.id-b.id));
  if(bottom)requestAnimationFrame(()=>{if(list.current)list.current.scrollTop=list.current.scrollHeight;});
 }
 useEffect(()=>{
  mounted.current=true;
  let stopped=false;
  async function update(){
   if(document.hidden)return;
   try{
    const rows=await rpc<Line[]>("read",r.id);
    if(stopped)return;
    if(!list.current?.querySelector("article"))canLoad(rows.length===60);
    report(old=>old==="Chat interrupted. Retrying…"?"":old);
    merge(rows);
   }catch(e){
    if(stopped)return;
    if((e as Error).message.includes("no longer")){set([]);back();refresh();}
    else report("Chat interrupted. Retrying…");
   }
  }
  void update();const timer=setInterval(update,4000);
  document.addEventListener("visibilitychange",update);
  return()=>{mounted.current=false;stopped=true;clearInterval(timer);document.removeEventListener("visibilitychange",update);};
 },[r.id]);
 async function send(){
  if(!draft.trim()||busy)return;
  wait(true);report("");
  try{
   const rows=await rpc<Line[]>("send",r.id,draft.trim());
   merge(rows,true);type("");show(false);cue("save");refresh();
  }catch(e){report((e as Error).message.includes("Wait a minute")?"Wait a minute before sending more messages.":"Couldn’t confirm delivery. Check the chat before retrying.");}
  finally{wait(false);requestAnimationFrame(()=>input.current?.focus());}
 }
 const team=r.kind==="team";
 return <section className="chat-thread" aria-label={r.title}>
  <div className="chat-head">
   <button aria-label="Back to conversations" onClick={back}>←</button>
   <StudentAvatar name={r.title} src={r.photo}/>
   <div><h2>{r.title}</h2><p>{r.subtitle}</p></div>
   {team?<button disabled={busy} onClick={async()=>{
    if(!confirm("Leave this chat permanently? You’ll stay on the competition team."))return;
    wait(true);
    try{await rpc("leave",r.id);back();refresh();}
    catch{report("Couldn’t leave. Please try again.");wait(false);}
   }}>Leave chat</button>:<Link href={"/circle/"+r.peer}>Profile</Link>}
  </div>
  {team&&<p className="chat-note">Temporary team chat. Messages disappear when the competition ends. <Link href="/circle">Connect on Circle</Link> to stay in touch.</p>}
  <div className="chat-log" ref={list} role="log" aria-label="Messages" data-swipe-ignore>
   {more&&<button onClick={async()=>{
    const el=list.current!,height=el.scrollHeight;
    try{const rows=await rpc<Line[]>("read",r.id,undefined,lines[0].id);canLoad(rows.length===60);merge(rows);
     requestAnimationFrame(()=>{el.scrollTop+=el.scrollHeight-height;});}catch{report("Couldn’t load earlier messages.");}
   }}>Earlier messages</button>}
   {!lines.length&&<p>Say hello 👋</p>}
   {lines.map(l=><article key={l.id} className={l.mine?"mine":""}>
    {!l.mine&&team&&<strong>{l.name}</strong>}
    <div dir="auto">{l.body}</div>
    <time dateTime={l.sent}>{new Date(l.sent).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}</time>
   </article>)}
  </div>
  {error&&<p role="alert">{error}</p>}
  {emoji&&<div className="emoji-pick">{Array.from("👋😀😂😍🙌👍🔥🎉💯🙏🤝👏✅🚀").map(x=>
   <button key={x} disabled={busy} onClick={()=>{type(s=>s.length+x.length<=1200?s+x:s);input.current?.focus();}}>{x}</button>)}</div>}
  <form onSubmit={e=>{e.preventDefault();void send();}}>
   <button type="button" aria-expanded={emoji} aria-label="Emojis" onClick={()=>show(!emoji)}>😊</button>
   <input aria-label="Message" placeholder="Write a message" autoComplete="off" maxLength={1200} value={draft} readOnly={busy} ref={input} onChange={e=>type(e.target.value)}/>
   <button className="tool-action" disabled={!draft.trim()||busy}>Send</button>
  </form>
 </section>;
}
export default function Messages(){
 const [rooms,set]=useState<Room[]>(),[choice,choose]=useState(new URLSearchParams(location.search).get("room")||"");
 const [query,search]=useState(""),[error,fail]=useState(false),[revision,refresh]=useState(0);
 const seen=useRef<number>();
 useEffect(()=>{
  let current=true;
  async function update(){
   if(document.hidden)return;
   try{
    const data=await rpc<Room[]>("list");
    if(!current)return;
    if(seen.current!==undefined && data.some(r=>!r.mine && (r.latest||0)>seen.current!))cue("message");
    seen.current=Math.max(seen.current||0,...data.map(r=>r.latest||0));
    fail(false);set(data);
   }catch{if(current)fail(true);}
  }
  void update();const timer=setInterval(update,8000);
  document.addEventListener("visibilitychange",update);
  return()=>{current=false;clearInterval(timer);document.removeEventListener("visibilitychange",update);};
 },[revision]);
 const active=rooms?.find(r=>r.id===choice||r.peer===choice);
 const matches=rooms?.filter(r=>(r.title+" "+(r.subtitle||"")).toLowerCase().includes(query.trim().toLowerCase()));
 return <><h1>Messages</h1>
 {error&&<p role="alert">Couldn’t refresh chats. <button onClick={()=>refresh(n=>n+1)}>Retry</button></p>}
 <div className={"chat-box"+(active?" active":"")}>
  <aside>
   <input type="search" placeholder="Search people or teams" aria-label="Search chats" value={query} onChange={e=>search(e.target.value)}/>
   {matches?.map(r=><button key={r.id} aria-pressed={active?.id===r.id} onClick={()=>choose(r.id)}>
    <StudentAvatar src={r.photo} name={r.title}/>
    <span><b>{r.title}</b><small>{r.kind==="team"?"Team · ":""}{r.preview||r.subtitle||"Start a chat"}</small></span>
   </button>)}
   {!rooms&&!error&&<p>Loading conversations…</p>}
   {matches?.length===0&&<p>{query?"No matching chats.":"Your connections and registered teams appear here."} <Link href="/circle">Find people</Link></p>}
  </aside>
  {active?<Thread key={active.id} room={active} back={()=>choose("")} refresh={()=>refresh(n=>n+1)}/>:<div className="chat-empty">Choose a connection or registered team.</div>}
 </div></>;
}
