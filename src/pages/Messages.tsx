import {useEffect,useRef,useState} from "react";
import {supabase} from "../lib/supabase";
import {cue} from "../lib/feedback";
import {announceNotificationsChanged,NOTICE_RECEIVED} from "../components/NotificationBell";
import {Link,useLocation} from "../lib/router";
import {StudentAvatar} from "../components/circle/StudentCard";

type Room={left?:boolean;unread?:number;id:string;kind:"team"|"direct";title:string;subtitle:string;photo:string|null;peer?:string;latest?:number;preview?:string;mine?:boolean};
type Member={name:string;sender:string;photo:string|null;public:boolean};
function Identity({person:p}:{person:Member}){
 const face=<><StudentAvatar name={p.name||"Student"} src={p.photo} className="chat-face"/><strong>{p.name||"Student"}</strong></>;
 return p.public?<Link className="chat-person" href={"/circle/"+p.sender}>{face}</Link>:<span className="chat-person">{face}</span>;
}
function Avatar({room}:{room:Room}){
 return room.kind==="team"?<span className="team-monogram" aria-hidden="true">{room.title.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join("").toUpperCase()||"T"}</span>:<StudentAvatar name={room.title||"Student"} src={room.photo}/>;
}
type Line=Member&{id:number;event?:string;body:string;mine:boolean;sent:string};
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
 const [members,showMembers]=useState(false),[roster,fill]=useState<Member[]>();
 const confirmed=useRef(0);
 const latest=lines[lines.length-1]?.id;
 function seen(){
  const el=list.current;
  if(!el||document.hidden||!latest||latest<=confirmed.current||el.scrollHeight-el.scrollTop-el.clientHeight>35)return;
  confirmed.current=latest;
  void rpc("seen",r.id,undefined,latest).then(()=>{announceNotificationsChanged();if(mounted.current)refresh();})
   .catch(()=>{confirmed.current=0;});
 }
 useEffect(()=>{
  const frame=requestAnimationFrame(seen);
  const timer=setInterval(seen,5000);
  document.addEventListener("visibilitychange",seen);
  return ()=>{cancelAnimationFrame(frame);clearInterval(timer);document.removeEventListener("visibilitychange",seen);};
 },[latest]);
 useEffect(()=>{
  if(!members)return;
  let live=true;
  void rpc<Member[]>("members",r.id).then(data=>{if(live)fill(data);}).catch(()=>{if(live){showMembers(false);report("Couldn’t load members. Try again.");}});
  return ()=>{live=false;};
 },[members,latest,r.id]);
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
   <button data-hint="" aria-label="Back to conversations" onClick={back}>←</button>
   <Avatar room={r}/>
   <div><h2>{r.title}</h2><p>{r.subtitle}</p></div>
   {team&&<button className="see-members" data-hint="" aria-label="Group members" aria-expanded={members} onClick={()=>{fill(undefined);showMembers(!members);}}>
     <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
   </button>}
   {team?<button disabled={busy} onClick={async()=>{
    if(!confirm("Leave this chat? You’ll stay on the team and can rejoin before the competition ends."))return;
    wait(true);
    try{await rpc("leave",r.id);announceNotificationsChanged();back();refresh();}
    catch{report("Couldn’t leave. Please try again.");wait(false);}
   }}>Leave chat</button>:<Link href={"/circle/"+r.peer}>Profile</Link>}
  </div>
  {members&&<div className="chat-roster">
   <b>{roster?"Group members ("+roster.length+")":"Loading members…"}</b>
   {roster?.map(p=><Identity key={p.sender} person={p}/>)}
  </div>}
  {team&&<p className="chat-note">Temporary team chat. Messages disappear when the competition ends. <Link href="/circle">Connect on Circle</Link> to stay in touch.</p>}
  <div className="chat-log" ref={list} onScroll={seen} role="log" aria-label="Messages" data-swipe-ignore>
   {more&&<button onClick={async()=>{
    const el=list.current!,height=el.scrollHeight;
    try{const rows=await rpc<Line[]>("read",r.id,undefined,lines[0].id);canLoad(rows.length===60);merge(rows);
     requestAnimationFrame(()=>{el.scrollTop+=el.scrollHeight-height;});}catch{report("Couldn’t load earlier messages.");}
   }}>Earlier messages</button>}
   {!lines.length&&<p>Say hello 👋</p>}
   {lines.map(l=>l.event?<p className="chat-event" key={l.id}>{l.body}</p>:<article key={l.id} className={l.mine?"mine":""}>
    {team&&<Identity person={l}/>}
    <div dir="auto">{l.body}</div>
    <time dateTime={l.sent}>{new Date(l.sent).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}</time>
   </article>)}
  </div>
  {error&&<p role="alert">{error}</p>}
  {emoji&&<div className="emoji-pick">{Array.from("👋😀😂😍🙌👍🔥🎉💯🙏🤝👏✅🚀").map(x=>
   <button key={x} disabled={busy} onClick={()=>{type(s=>s.length+x.length<=1200?s+x:s);input.current?.focus();}}>{x}</button>)}</div>}
  <form onSubmit={e=>{e.preventDefault();void send();}}>
   <button type="button" aria-expanded={emoji} data-hint="" aria-label="Emojis" onClick={()=>show(!emoji)}>😊</button>
   <input aria-label="Message" placeholder="Write a message" autoComplete="off" maxLength={1200} value={draft} readOnly={busy} ref={input} onChange={e=>type(e.target.value)}/>
   <button className="tool-action" disabled={!draft.trim()||busy}>Send</button>
  </form>
 </section>;
}
export default function Messages(){
 const [rooms,set]=useState<Room[]>(),[choice,choose]=useState(new URLSearchParams(location.search).get("room")||"");
 const [query,search]=useState(""),[error,fail]=useState(false),[revision,refresh]=useState(0);
 const {search:params,navigate}=useLocation();
 const [joining,join]=useState(false),[problem,warn]=useState("");
 useEffect(()=>{choose(new URLSearchParams(params).get("room")||"");},[params]);
 function open(id:string){
  warn("");choose(id);navigate(id?"/messages?room="+id:"/messages",{replace:true});
 }
 function reload(){refresh(n=>n+1);}
 useEffect(()=>{
  window.addEventListener(NOTICE_RECEIVED,reload);
  return ()=>window.removeEventListener(NOTICE_RECEIVED,reload);
 },[]);
 useEffect(()=>{
  let current=true;
  async function update(){
   if(document.hidden)return;
   try{
    const data=await rpc<Room[]>("list");
    if(!current)return;

    fail(false);set(data);
   }catch{if(current)fail(true);}
  }
  void update();const timer=setInterval(update,8000);
  document.addEventListener("visibilitychange",update);
  return()=>{current=false;clearInterval(timer);document.removeEventListener("visibilitychange",update);};
 },[revision]);
 const active=rooms?.find(r=>r.id===choice||r.peer===choice);
 const matches=rooms?.filter(r=>(r.title+" "+(r.subtitle||"")).toLowerCase().includes(query.trim().toLowerCase()));
 const total=rooms?.reduce((sum,r)=>sum+(r.unread||0),0)||0;
 return <><h1>Messages {total>0&&<small className="chat-summary">{total} unread</small>}</h1>
 {rooms&&choice&&!active&&<p role="status">This conversation is no longer available. Choose another chat.</p>}
 {error&&<p role="alert">Couldn’t refresh chats. <button onClick={()=>refresh(n=>n+1)}>Retry</button></p>}
 <div className={"chat-box"+(active?" active":"")}>
  <aside>
   <input type="search" placeholder="Search people or teams" aria-label="Search chats" value={query} onChange={e=>search(e.target.value)}/>
   {matches?.map(r=><button key={r.id} aria-pressed={active?.id===r.id} data-unread={!!r.unread} onClick={()=>open(r.id)}>
    <Avatar room={r}/>
    <span><b>{r.title}</b><small>{r.left?"You left · Rejoin chat":(r.kind==="team"?"Team · ":"")+(r.mine?"You: ":"")+(r.preview||r.subtitle||"Start a chat")}</small></span>
    {!!r.unread&&<em className="chat-dot" aria-label={r.unread+" unread"}>{r.unread>99?"99+":r.unread}</em>}
   </button>)}
   {!rooms&&!error&&<p>Loading conversations…</p>}
   {matches?.length===0&&<p>{query?"No matching chats.":"Your connections and registered teams appear here."} <Link href="/circle">Find people</Link></p>}
  </aside>
  {active?.left?<section className="chat-return">
   <Avatar room={active}/><h2>{active.title}</h2><p>You left this chat. You’re still on the competition team.</p>
   <button className="tool-action" disabled={joining} onClick={async()=>{
    join(true);warn("");
    try{await rpc("rejoin",active.id);announceNotificationsChanged();reload();}
    catch{warn("Couldn’t rejoin. Check your connection and whether the competition is still active.");}
    finally{join(false);}
   }}>Rejoin chat</button>
   {problem&&<p role="alert">{problem}</p>}
   <button className="tool-back" onClick={()=>open("")}>Back to chats</button>
  </section>:active?<Thread key={active.id} room={active} back={()=>open("")} refresh={reload}/>:<div className="chat-empty">Choose a connection or registered team.</div>}
 </div></>;
}
