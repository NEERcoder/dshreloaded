import {lazy,Suspense,useEffect,useRef,useState,type ReactNode} from "react";
import {useAuth} from "../../context/AuthContext";
import {Link,useLocation} from "../../lib/router";
import {progressOf,progressText,rosterHint} from "../../lib/competitionProgress";
import {roomCall,entryChange,type Room,type Player,type OwnPreview} from "../../lib/entryRoom";
import {cue} from "../../lib/feedback";
import {displayTeamCode} from "../../lib/teamCode";
import {
  competitionRegistrationOptions,getMyCompetitionRegistration,isListingOpen,joinCompetitionTeamByCode,
  registerForCompetitionSolo,requestToJoinCompetitionTeam,approveCompetitionTeamJoinRequest,rejectCompetitionTeamJoinRequest,
  submitCompetitionTeamRegistration,withdrawCompetitionRegistration,leaveCompetitionTeam,closeCompetitionTeam,
  type OpportunityRecord,type MyCompetitionRegistration,
} from "../../lib/dataAccess";
import {deadlineInstant} from "../../lib/deadline";
import {useDeadlineNow} from "../../hooks/useDeadlineNow";
import DialogLayer from "../DialogLayer";
import Icon from "../Icon";
import {Person,TeamTile,capacity} from "./TeamPlayers";
import type {EntryStart} from "./EntryButton";

const Student=lazy(async()=>{await import("../../assessments/assessment.css");return import("../../assessments/Student");});
type Mode="review"|"choose"|"join"|"create";
type Action=()=>Promise<unknown>;
type Run=(action:Action,success:string,then?:()=>void)=>Promise<void>;
function explain(e:unknown){
  const message=e instanceof Error?e.message:"";
  return !message || /failed to fetch|load failed|network|timeout/i.test(message) ?
    "Couldn’t confirm that change. Check your entry before trying again." :
    /duplicate key/i.test(message)?"This entry already exists. Refresh your team to check it.":message;
}
async function checked(job:Promise<{error:string|null}>){
  const result=await job;
  if(result.error)throw Error(result.error);
}

export default function CompetitionRegistration({opportunity:o,start,close}:{
  opportunity:OpportunityRecord;start?:EntryStart;close:()=>void
}){
  const {user,loading}=useAuth();
  const {navigate}=useLocation();
  const [entry,setEntry]=useState<MyCompetitionRegistration|null>();
  const [room,setRoom]=useState<Room>();
  const [person,setPerson]=useState<OwnPreview|null>();
  const [mode,select]=useState<Mode>("review");
  const [agreed,agree]=useState(false);
  const [name,setName]=useState(start?.teamName||"");
  const [code,setCode]=useState(()=>{
    if(start?.code)return start.code;
    if(window.location.hash==="#registration"){
      try{return sessionStorage.getItem("team-invite:"+o.id)||"";}catch{return "";}
    }
    return "";
  });
  useEffect(()=>{
    if(user && code){
      try{sessionStorage.removeItem("team-invite:"+o.id);}catch{/* Storage is optional. */}
    }
  },[user?.id,code,o.id]);
  const [showCode,toggleCode]=useState(!!code);
  const [help,toggleHelp]=useState(false);
  const [adding,expand]=useState(false);
  const [busy,wait]=useState(false);
  const [notice,tell]=useState("");
  const [error,report]=useState("");
  const [paper,play]=useState<string>();
  const [locked,lock]=useState(false);
  const [confirm,setConfirm]=useState("");
  const [retry,check]=useState(0);
  const id=o.id,options=competitionRegistrationOptions(o);
  const min=o.minTeamSize||1,max=o.maxTeamSize;
  const open=isListingOpen(o,useDeadlineNow(deadlineInstant(o.deadlineAt,o.deadline)));
  const lastEntry=useRef<{key:string,registered:boolean} | null>(null);
  const launch=useRef(start?.play);
  const focus=useRef<HTMLHeadingElement>(null);

  useEffect(()=>{
    if(!user || paper)return;
    let current=true,version=0;
    async function update(){
      if(document.hidden)return;
      const seq=++version;
      try{
        const r=await getMyCompetitionRegistration(id);
        if(!current || seq!==version)return;
        if(r.error)throw Error(r.error);
        const reg=r.data;
        if(launch.current && reg?.action?.paper){play(reg.action.paper);launch.current=false;return;}
        launch.current=false;
        const browse=mode==="join"||adding;
        const next=reg?.teamId || (!reg && browse)?await roomCall<Room>(id,browse?"browse":"read"):undefined;
        const profile=!reg && open && mode==="review"?await roomCall<OwnPreview|null>(id,"profile"):undefined;
        if(!current || seq!==version)return;
        if(profile!==undefined)setPerson(profile);
        const key=id+":"+user?.id, registered=reg?.status==="registered";
        if(registered && lastEntry.current?.key===key && !lastEntry.current.registered){
          cue("reward");tell("Registration complete! Your participation certificate is ready.");
        }
        lastEntry.current={key,registered};
        setEntry(reg);setRoom(next);wait(false);
      }catch(e){if(current && seq===version){report(explain(e));wait(false);}}
    }
    void update();
    const timer=setInterval(update,15000);
    document.addEventListener("visibilitychange",update);
    return ()=>{current=false;clearInterval(timer);document.removeEventListener("visibilitychange",update);};
  },[user?.id,id,mode,adding,paper,retry,open]);
  useEffect(()=>{
    focus.current?.focus({preventScroll:true});
    focus.current?.closest(".entry-panel")?.scrollTo(0,0);
  },[mode,entry?.registrationId,paper]);
  useEffect(()=>{if(error)document.getElementById("entry-error")?.focus();},[error]);
  const pending=useRef(false);
  const run:Run=async(act,success,then)=>{
    if(busy||pending.current)return;
    pending.current=true;wait(true);report("");tell("");
    try{await act();cue("team");tell(success);then?.();entryChange();}
    catch(e){report(explain(e));}
    finally{pending.current=false;check(n=>n+1);}
  };
  function choose(next:Mode){select(next);report("");tell("");}
  function dismiss(){
    if(locked || pending.current)return;
    if(paper){play(undefined);entryChange();return;}
    close();
  }
  function login(){
    if(code){
      try{sessionStorage.setItem("team-invite:"+id,code);}catch{/* The original invite still works after sign-in. */}
    }
    const next="/opportunities/"+id+"#registration";
    close();navigate("/login?next="+encodeURIComponent(next));
  }
  function confirmAction(label:string,act:Action){
    if(confirm!==label){setConfirm(label);return;}
    void run(act,"Entry updated.",()=>{setConfirm("");select("review");agree(false);expand(false);});
  }
  const status=entry && progressOf(entry);
  const count=entry?.memberCount||0;
  const full=!!max && count>=max;
  const canEdit=!!entry && !!room && !room.locked && open && !full && !entry.submitted && !entry.action?.locked;
  const title=entry?entry.teamName||"Individual entry":mode==="review"?"Review your details":"Choose your entry";
  const teams=(room?.teams??[]).slice().sort((a,b)=>Number(b.id===start?.teamId)-Number(a.id===start?.teamId)||Number(b.invited)-Number(a.invited));
  const hint=max?"At "+max+" members the roster locks. No one can leave or disband the team.":"The roster locks when the round starts or registration closes.";
  const afterReview=()=>choose(start?.teamName?"create":start?.teamId||code?"join":"choose");

  if(paper)return <DialogLayer label="Competition assessment" dismiss={dismiss}>
    <div className="ax-root entry-test"><div className="ax">
      {!locked && <button type="button" onClick={dismiss}>Back to competition</button>}
      <Suspense fallback={<p role="status">Opening assessment…</p>}>
        <Student key={paper} id={paper} onLock={lock} onSubmitted={entryChange}/>
      </Suspense>
    </div></div>
  </DialogLayer>;

  return <DialogLayer label={o.title+" registration"} dismiss={dismiss}>
    <div className="entry-shade" onClick={e=>{if(e.target===e.currentTarget)dismiss();}}>
      <div className="entry-panel">
        <header><div><small>{o.title}</small><h2 ref={focus} tabIndex={-1}>{title}</h2></div>
          <button type="button" aria-label="Close registration" onClick={dismiss}><Icon name="close"/></button>
        </header>
        {error && <p id="entry-error" tabIndex={-1} role="alert">{error} <button type="button" onClick={()=>{report("");check(n=>n+1);}}>Refresh</button></p>}
        {notice && <p key={notice} role="status" className="entry-note">{notice}</p>}
        {loading || (user && entry===undefined) ? !error && <p role="status">Checking your entry…</p> :
        !user ? <><p>Sign in to review the details shared with {o.organization||"the organizer"}.</p>
          <button type="button" className="entry-primary entry-wide" onClick={login}>Sign in to continue <Icon name="arrow"/></button></> :
        entry && status ? <>
          <div className="entry-state">
            {!entry.action?.paper && <strong data-progress={status}>{progressText(status)}</strong>}
            {entry.action?.paper && <button type="button" className="entry-primary" onClick={()=>play(entry.action!.paper)}>
              <Icon name="play"/>{progressText(status)}</button>}
            {entry.teamId && <span><Icon name="users"/> {capacity(count,max)}</span>}
          </div>
          {entry.action?.round && !entry.action.paper && <p>Your captain plays this round for the team.</p>}
          {status==="submitted" && <p>Your answers are in. The result will appear here.</p>}
          {status==="qualified" && <p>You’re shortlisted. Check here for the next round.</p>}
          {status==="not_selected" && <p>Your entry didn’t qualify for the next round.</p>}
          {entry.status==="registered" && <nav className="student-shortcuts">
            <Link href="/certificates" onClick={close}><Icon name="award"/>My certificates</Link>
            {entry.teamId && <Link href={"/messages?room="+entry.teamId} onClick={close}><Icon name="message"/>Team chat</Link>}
          </nav>}
          {entry.teamId && room ? <>
            <progress value={Math.min(count,min)} max={min} aria-label="Required members"/>
            <p>{status==="incomplete"?rosterHint(count,min,max):full?"Team full · Roster locked":room.locked?"Roster locked":rosterHint(count,min,max)}</p>
            <h3>Team members</h3>
            {room.members.map((p,i)=><Person player={p} key={p.userId||i}/>)}
            {canEdit && <p>{hint}</p>}
            {canEdit && <button type="button" className="entry-primary entry-wide" aria-expanded={adding}
              onClick={()=>expand(!adding)}><Icon name={adding?"chevron-down":"plus"}/>{adding?"Hide invitations":"Add members"}
              {room.requests.length>0 && " ("+room.requests.length+" requests)"}</button>}
            {(adding || room.locked && room.invites.length>0) && <InvitePlayers room={room} busy={busy} competition={o} run={run} captain={entry.captain} canEdit={canEdit}/>}
            {status==="withdrawn" && entry.captain && open && count>=min &&
              <button type="button" className="entry-primary" disabled={busy} onClick={()=>void run(()=>checked(submitCompetitionTeamRegistration(entry.teamId!)),"Team registered.")}>Register again</button>}
            {canEdit && <div className="entry-danger">
              {confirm && <button onClick={()=>setConfirm("")}>Cancel</button>}
              <button type="button" disabled={busy} onClick={()=>confirmAction(entry.captain?"Disband team":"Leave team",
                ()=>checked(entry.captain?closeCompetitionTeam(entry.teamId!):leaveCompetitionTeam(entry.teamId!)))}>
                {confirm?"Confirm "+confirm.toLowerCase():entry.captain?"Disband team":"Leave team"}
              </button></div>}
          </> : status==="registered" && !entry.action?.started && open && <div className="entry-danger">
            {confirm && <button onClick={()=>setConfirm("")}>Cancel</button>}
            <button type="button" disabled={busy} onClick={()=>confirmAction("Withdraw",()=>checked(withdrawCompetitionRegistration(entry.registrationId)))}>{confirm?"Confirm withdrawal":"Withdraw registration"}</button>
          </div>}
        </> : !open ? <p>Registration has closed.</p> :
        !person ? <><p>Complete your student profile before registering.</p><button className="entry-primary" onClick={()=>{close();navigate("/dashboard");}}>Complete profile</button></> :
        mode==="review" ? <div className="entry-review">
          <div><Person player={person}/><p>{[person.email,person.phone].filter(Boolean).join(" · ")}</p></div>
          <label><input type="checkbox" checked={agreed} disabled={busy} onChange={e=>agree(e.target.checked)}/>
            <span>I agree to share my name, email and phone number with JAVLIN and {o.organization||"the competition organizer"} for this competition.</span>
          </label>
          {options.createTeam && <p>When you join, create or request a team, your Circle profile can appear to participants here, even if private. Your phone and email stay off team cards.</p>}
          <button type="button" className="entry-primary entry-wide" disabled={!agreed||busy}
            onClick={()=>void run(async()=>{
              await roomCall(id,"consent",undefined,"organizer-v1");
              if(!options.createTeam)await checked(registerForCompetitionSolo(id));
            },options.createTeam?"":"You’re registered.",options.createTeam?afterReview:undefined)}>
            {busy?"Saving…":options.createTeam?"Continue":"Register now"}<Icon name="arrow"/>
          </button>
        </div> : <>
          <div className="entry-options" data-mode={mode}>
            <button type="button" disabled={busy} aria-pressed={mode==="join"} onClick={()=>choose("join")}><Icon name="users"/>Join a team</button>
            <button type="button" disabled={busy} aria-pressed={mode==="create"} onClick={()=>choose("create")}><Icon name="plus"/>Create a team</button>
          </div>
          <p>{min} required{max && min!==max?" · Up to "+max+" members":""}. {hint}</p>
          {mode==="choose" && options.solo && <button className="entry-secondary entry-wide" disabled={busy} onClick={()=>void run(()=>checked(registerForCompetitionSolo(id)),"You’re registered.")}>Register solo</button>}
          {mode==="join" && <div className="entry-stage">
            <div className="entry-heading"><h3>Teams looking for members</h3>
              <button type="button" aria-label="About joining teams" aria-expanded={help} onClick={()=>toggleHelp(!help)}>?</button>
              <button type="button" aria-expanded={showCode} onClick={()=>toggleCode(!showCode)}>Have a code?</button>
            </div>
            {help && <p>Send a request for the captain to approve. A code or invitation lets you join right away. Joining one team makes you unavailable to others.</p>}
            {showCode && <form className="entry-code" onSubmit={e=>{e.preventDefault();void run(()=>checked(joinCompetitionTeamByCode(code,id)),"You joined the team.");}}>
              <input aria-label="Team code" placeholder="Enter team code" autoComplete="off" required value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/>
              <button className="entry-primary" disabled={busy||!code.trim()}>Join</button></form>}
            {!room?<p role="status">Finding teams…</p>:<>
              <label className="entry-seek"><input type="checkbox" checked={room.seeking} disabled={busy}
                onChange={()=>void run(()=>roomCall(id,"seek",undefined,room.seeking?"no":"yes"),room.seeking?"Removed from the player list.":"Captains can now invite you.")}/>
                Show me to captains looking for players</label>
              {teams.length?<ul className="entry-tiles">{teams.map(t=><TeamTile key={t.id} max={max} team={t} busy={busy}
                join={()=>void run(()=>t.invited?roomCall(id,"accept",t.id):checked(requestToJoinCompetitionTeam(t.id)),
                  t.invited?"You joined the team.":"Request sent to the captain.")}/>)}</ul>:
                <p>No teams are recruiting yet. Create one or enter a code.</p>}
            </>}
          </div>}
          {mode==="create" && <form className="entry-stage" onSubmit={e=>{
            e.preventDefault();void run(()=>roomCall(id,"create",undefined,name.trim()),"Team created.",()=>expand(true));
          }}>
            <label>Team name<input type="text" value={name} placeholder="Enter team name" maxLength={60} required onChange={e=>setName(e.target.value)}/></label>
            <div className="entry-heading"><h3>Team members</h3><strong>{capacity(1,max)}</strong></div>
            <Person player={{...person,captain:true}}/>
            <button className="entry-primary entry-wide" disabled={busy||!name.trim()}><Icon name="plus"/>{busy?"Creating…":"Create team & add members"}</button>
          </form>}
          <button type="button" className="entry-back" disabled={busy} onClick={()=>choose(mode==="choose"?"review":"choose")}><Icon name="arrow-left"/>Back</button>
        </>}
      </div>
    </div>
  </DialogLayer>;
}

function InvitePlayers({room,busy,competition:o,run,captain,canEdit}:{
  room:Room;busy:boolean;competition:OpportunityRecord;run:Run;captain:boolean;canEdit:boolean
}){
  const [panel,show]=useState<"invite"|"link"|"code">(captain?"invite":"link");
  const [tab,select]=useState(room.requests.length?1:0);
  const [message,tell]=useState("");
  const [query,search]=useState("");
  const code=displayTeamCode(room.code||"");
  const link=window.location.origin+"/opportunities/"+o.id+"#join="+encodeURIComponent(code);
  const recipients=room.invites.concat(room.requests);
  const available=room.candidates.filter(p=>(p.fullName+" "+p.collegeName).toLowerCase().includes(query.toLowerCase().trim()));
  function list(players:Player[],empty:string,action:(p:Player)=>ReactNode){
    return <div className="entry-players">{players.length ? players.map((p,i)=><Person key={p.userId||i} player={p}>{action(p)}</Person>) : <p>{empty}</p>}</div>;
  }
  function invite(p:Player){
    const sent=recipients.find(x=>x.userId===p.userId);
    return sent ? <small>{sent.requestId?"Requested":"Invited"}</small> :
      <button type="button" disabled={busy} onClick={()=>void run(()=>roomCall(o.id,"invite",p.userId),"Invitation sent.")}>Invite</button>;
  }
  async function share(text:string){
    try{
      if(navigator.share)await navigator.share({text});
      else{await navigator.clipboard.writeText(text);tell("Copied.");}
    }catch(e){if(!(e instanceof Error && e.name==="AbortError"))tell("Select the text above to copy it.");}
  }
  const sent=list(room.invites,"No invitations yet.",p=><small>{p.status}</small>);
  if(!canEdit)return <details><summary>Invites sent ({room.invites.length})</summary>{sent}</details>;
  return <div className="entry-stage">
    <div className="entry-tabs">
      {captain && <button aria-pressed={panel==="invite"} onClick={()=>show("invite")}>Invite connections</button>}
      <button aria-pressed={panel==="link"} onClick={()=>{show("link");tell("");}}>Share link</button>
      <button aria-pressed={panel==="code"} onClick={()=>{show("code");tell("");}}>Share code</button>
    </div>
    {panel!=="invite" ? <><div className="entry-code">
      <input aria-label={panel==="link"?"Invite link":"Invite code"} readOnly onFocus={e=>e.target.select()} value={panel==="link"?link:code}/>
      <button type="button" className="entry-primary" onClick={()=>void share(panel==="link"?link:code)}>{"share" in navigator?"Share":"Copy"}</button></div>
      <p role="status">{message||"Anyone with this code can join. Share it privately."}</p></> :
      captain && <>
        <input type="search" aria-label="Search players" value={query} placeholder="Find by name or college" onChange={e=>search(e.target.value)}/>
        <div className="entry-columns">
          <section><h3>Connections</h3>
            {list(available.filter(p=>p.connected),"No available connections.",invite)}
          </section>
          <section><h3>Players seeking a team</h3>
            <div className="entry-tabs">
              {["Players","Requests received ("+room.requests.length+")","Invites sent"].map((s,i)=>
                <button key={i} type="button" aria-pressed={tab===i} onClick={()=>select(i)}>{s}</button>)}
            </div>
            {tab===0?list(available.filter(p=>p.seeking),"No players looking yet.",invite):tab===2?sent:
              list(room.requests,"No pending requests.",p=><div className="entry-respond">
                <button disabled={busy} onClick={()=>void run(()=>checked(approveCompetitionTeamJoinRequest(p.requestId!)),"Member added.")}>Accept</button>
                <button disabled={busy} onClick={()=>void run(()=>checked(rejectCompetitionTeamJoinRequest(p.requestId!)),"Request declined.")}>Decline</button>
              </div>)}
          </section>
        </div>
      </>}
  </div>;
}
