import {lazy,Suspense,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {StudentAvatar} from "../circle/StudentCard";
import type {Player,OpenTeam} from "../../lib/entryRoom";
import Icon from "../Icon";
import DialogLayer from "../DialogLayer";

const Profile=lazy(()=>import("../../pages/StudentProfilePage"));
function Popup({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  return createPortal(<DialogLayer label={title} dismiss={close}>
    <div className="entry-shade"><div className="entry-panel">
      <header><h2>{title}</h2><button type="button" aria-label="Close" onClick={close}><Icon name="close"/></button></header>
      {children}
    </div></div>
  </DialogLayer>,document.body);
}
export function Person({player:p,children,team}:{player:Player;children?:ReactNode;team?:string}){
  const [view,show]=useState(false);
  return <div className="entry-person">
    <StudentAvatar name={p.fullName||"Student"} src={p.avatarUrl} className="entry-avatar"/>
    <div className="entry-id">
      {team && <div className="entry-team-name">{team}</div>}
      <div>{p.userId ? <button type="button" aria-haspopup="dialog" onClick={()=>show(true)}>{p.fullName}</button> : <strong>{p.fullName}</strong>}
        {p.captain && <small>Captain</small>}</div>
      <p>{p.collegeName||"College not listed"}</p>
    </div>
    {children}
    {view && <Popup title="Circle profile" close={()=>show(false)}>
      <Suspense fallback={<p role="status">Loading profile…</p>}><Profile userId={p.userId} teamPreview={p}/></Suspense>
    </Popup>}
  </div>;
}
export const capacity=(n:number,max?:number|null)=>max ? n+"/"+max : String(n);
export function TeamTile({team:t,max,busy,join}:{team:OpenTeam;max?:number|null;busy:boolean;join:()=>void}){
  const [view,show]=useState(false);
  const size="("+capacity(t.members.length,max)+")";
  return <li>
    <Person player={t.members[0]} team={t.name}/>
    <div className="entry-tile-actions">
      <span><Icon name="users"/>{size}</span>
      <button type="button" aria-haspopup="dialog" onClick={()=>show(true)}>View members</button>
      <button type="button" className="entry-primary" disabled={busy||(!t.invited && t.pending)} onClick={join}>
        {t.invited ? "Accept invite" : t.pending ? "Request sent" : "Send request"}
      </button>
    </div>
    {view && <Popup title={t.name+" "+size} close={()=>show(false)}>
      {t.members.map((p,i)=><Person key={p.userId||i} player={p}/>)}
    </Popup>}
  </li>;
}
