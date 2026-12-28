import { useEffect, useRef, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import "./pulse.css";

import { Link, useLocation } from "../lib/router";
import { getOpenTeamRoles, getPulsePosts, type PulsePostRecord } from "../lib/dataAccess";
import { sanitizeExternalUrl } from "../lib/urlSafety";

const NEWS_DESK_MAILTO = "mailto:hello@javlin.space?subject=Campus%20news%20for%20JAVLIN%20Pulse";

/** "campus_story" -> "Campus Story". Labels derive from the stored slug. */
function categoryLabel(value: string): string {
  return value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function postedLabel(createdAt: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** "2 h ago" inside a week, then the date — the reference's own rhythm. */
function agoLabel(createdAt: string): string {
  const time = new Date(createdAt).getTime();
  if (Number.isNaN(time)) return "";
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days <= 7) return `${days} d ago`;
  return postedLabel(createdAt);
}

function StoryImage({post}: {post: PulsePostRecord}) {
  const [failed,setFailed] = useState(false);
  const url = sanitizeExternalUrl(post.imageUrl);
  return <div className="pulse-photo">{url && !failed
    ? <img src={url} alt="" loading="lazy" onError={()=>setFailed(true)}/>
    : <Icon name="newspaper"/>}</div>;
}

function StoryMeta({post}: {post: PulsePostRecord}) {
  const date = post.publishedAt ?? post.createdAt;
  return <div className="pulse-meta">
    <span>{categoryLabel(post.category)}</span>
    <time dateTime={date} title={postedLabel(date)}>{agoLabel(date)}</time>
  </div>;
}

function Reader({post,close}: {post:PulsePostRecord;close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [copy,setCopy]=useState("");
  const source=sanitizeExternalUrl(post.externalUrl);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  async function copyStory() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopy("Link copied");
    } catch { setCopy(window.location.href); }
  }
  return <dialog ref={dialog} aria-labelledby="pulse-title" className="pulse-reader"
    onCancel={close} onClick={event=>{if(event.target===dialog.current)close();}}>
    <article>
      <header>
        <StoryMeta post={post}/>
        <button type="button" aria-label="Close story" onClick={close}><Icon name="close"/></button>
      </header>
      <h2 id="pulse-title">{post.title}</h2>
      {post.summary && post.summary.trim()!==post.content.trim() && <p className="pulse-deck">{post.summary}</p>}
      {post.imageUrl && <StoryImage post={post}/>}
      <p>{post.content || post.summary}</p>
      <footer>
        {source && <a href={source} target="_blank" rel="noreferrer">Open source <Icon name="external"/></a>}
        <button type="button" onClick={()=>void copyStory()}><Icon name="copy"/> Copy link</button>
        <span role="status">{copy}</span>
      </footer>
    </article>
  </dialog>;
}

export default function PulsePage() {
  const {search,navigate}=useLocation();
  const [posts,setPosts]=useState<PulsePostRecord[]>([]);
  const [roles,setRoles]=useState(0);
  const [topic,setTopic]=useState("all");
  const [term,setTerm]=useState("");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(false);
  const [attempt,setAttempt]=useState(0);

  useEffect(()=>{
    let active=true;
    setLoading(true);
    setError(false);
    void getPulsePosts(48).then(result=>{
      if (!active) return;
      setPosts(result.data);
      setError(Boolean(result.error));
      setLoading(false);
    });
    void getOpenTeamRoles().then(result=>{
      if(active && !result.error) setRoles(result.data.filter(role=>role.isOpen).length);
    });
    return ()=>{active=false;};
  },[attempt]);

  const selectedId = new URLSearchParams(search).get("post");
  const selected = posts.find(post=>post.id===selectedId);
  const categories=[...new Set(posts.map(post=>post.category))].sort();
  const query=term.trim().toLowerCase();
  const matches=posts.filter(p=>(topic==="all" || p.category===topic)
    && [p.title,p.summary,p.content,categoryLabel(p.category)].join(" ").toLowerCase().includes(query));

  return <PageShell title="Pulse | JAVLIN" description="Campus news, announcements and student stories.">
    <div className="pulse-page">
      <header className="pulse-top">
        <div className="pulse-word">
          <svg viewBox="0 0 56 38" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 22H14L21 5L29 34L36 13L42 22H54"/>
          </svg>
          <h1 className="pulse-name">Pulse</h1><span>Campus news</span>
        </div>
        <a href={NEWS_DESK_MAILTO}><Icon name="mail"/> Send a tip</a>
      </header>
      <div className="pulse-tools">
        <label>
          <Icon name="search"/>
          <input type="search" aria-label="Search campus news" value={term} onChange={e=>setTerm(e.target.value)} placeholder="Search campus news"/>
        </label>
        <div role="group" aria-label="News topics">
          {["all",...categories].map(c=><button key={c} type="button" aria-pressed={c===topic}
            onClick={()=>setTopic(c)}>{c==="all"?"All news":categoryLabel(c)}</button>)}
        </div>
      </div>
      {loading ? <div className="skeleton-shimmer h-56 rounded-2xl" role="status"><span className="sr-only">Loading stories…</span></div> :
        error ? <div className="pulse-empty" role="alert">News couldn’t load. <button onClick={()=>setAttempt(attempt+1)}>Retry</button></div> :
        !matches.length ? <div className="pulse-empty" role="status">
          {posts.length ? <>No matching stories. <button onClick={()=>{setTerm("");setTopic("all");}}>Clear filters</button></> : "No stories published yet."}
        </div> :
        <div className="pulse-feed">
          {matches.map((post,i)=><article key={post.id} className={i===0?"pulse-story is-lead":"pulse-story"}>
            <StoryImage post={post}/>
            <div className="pulse-copy">
              <StoryMeta post={post}/>
              <h2><button type="button" onClick={()=>navigate("/pulse?post="+encodeURIComponent(post.id))}>{post.title}</button></h2>
              {(post.summary || post.content) && <p>{post.summary || post.content}</p>}
              <span className="pulse-read">Read story <Icon name="arrow"/></span>
            </div>
          </article>)}
        </div>}
      {roles>0 && <Link href="/join" className="pulse-join"><Icon name="users"/>Join JAVLIN <span>{roles} open {roles===1?"role":"roles"}</span><Icon name="arrow"/></Link>}
      {selected && <Reader key={selected.id} post={selected} close={()=>navigate("/pulse",{replace:true})}/>}
    </div>
  </PageShell>;
}
