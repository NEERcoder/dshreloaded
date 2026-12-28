import CollegeLogo from "../CollegeLogo";
import { useEffect, useMemo, useState } from "react";
import {
  getApprovedReviews, getColleges, getMentors, getPulsePosts, getStudentDirectory, getVideos,
} from "../../lib/dataAccess";
import { buildCollegeSearchIndex, searchColleges } from "../../lib/collegeSearch";
import { Link } from "../../lib/router";
import { searchKey, searchWords } from "../../lib/discoveryLinks";
import Icon from "../Icon";
import "./search.css";

type Hit = {title:string; slug?:string; href:string; group:string; detail?:string; icon:string; keys?:string; rank?:number};

async function readDirectory() {
  // Load only for a search. Reuse the same public projections and visibility rules as each directory.
  const [schools,mentors,clips,stories,people,reviews] = await Promise.all([
    getColleges(),getMentors(),getVideos(),getPulsePosts(48),getStudentDirectory(Infinity),getApprovedReviews(1000)
  ]);
  const hits:Hit[] = [
    ...mentors.data.map(m=>({title:m.name,group:"Mentors",icon:"mentor",detail:m.college || m.role || "",
      href:"/mentors?q="+encodeURIComponent(m.name),keys:[m.course,m.expertise,m.role,m.bio,m.year].join(" ")})),
    ...clips.data.map(v=>({title:v.title,group:"College videos",icon:"play",detail:v.college || "",
      href:"/college-videos?q="+encodeURIComponent(v.title),keys:[v.category,v.description].join(" ")})),
    ...people.data.filter(p=>p.isPublic).map(p=>({title:p.fullName,group:"Students",icon:"users",
      href:"/circle/"+p.userId,detail:p.collegeName,keys:[p.course,p.headline,p.instagramHandle,p.graduationYear].join(" ")})),
    ...stories.data.map(p=>({title:p.title,group:"Pulse",icon:"pulse",
      href:"/pulse?post="+encodeURIComponent(p.id),detail:p.category.replace(/_/g," "),keys:p.summary+" "+p.content})),
    ...reviews.data.filter(r=>r.collegeSlug && r.status==="approved").map(r=>({
      title:r.collegeName || "Student review",slug:r.collegeSlug ?? undefined,group:"Reviews",icon:"review",detail:r.rating+"/5 · "+r.review,
      href:"/explore/"+r.collegeSlug+"#reviews"})),
  ];
  return {
    index:buildCollegeSearchIndex(schools.data),
    hits:hits.map(hit=>({...hit,keys:searchKey([hit.title,hit.detail,hit.group,hit.keys].join(" "))})),
    partial:[schools,mentors,clips,stories,people,reviews].some(result=>result.error),
  };
}

function find(directory:Awaited<ReturnType<typeof readDirectory>>,query:string) {
  const tokens = searchWords(query);
  if (!tokens.length) return [];
  const hits: Hit[] = directory.hits.filter(h=>tokens.every(word=>h.keys.includes(word)))
    .map(hit=>({...hit,rank:searchKey(hit.title).includes(searchKey(query)) ? 0 : 2}));
  const tab = tokens.some(t=>t.startsWith("review") || t.startsWith("rating")) ? "reviews" :
    tokens.some(t=>t.startsWith("course") || t.startsWith("program")) ? "courses" :
    tokens.some(t=>t.startsWith("video")) ? "videos" : "overview";
  const term = tokens.filter(t=>!(/^(reviews?|ratings?|courses?|programs?|videos?|photos?|campus|placements?)$/).test(t)).join(" ");
  if (term) {
    for (const {college:c} of searchColleges(directory.index,term,directory.index.entries.length)) {
      hits.push({title:c.name,slug:c.slug,detail:c.location,group:"Colleges",icon:"building",rank:1,
        href:"/explore/"+c.slug+(tab==="overview" ? "" : "#"+tab)});
    }
  }
  return hits.sort((a,b)=>(a.rank ?? 0)-(b.rank ?? 0));
}

export default function MoreSearchResults({query}:{query:string}) {
  const [data,setData] = useState<Awaited<ReturnType<typeof readDirectory>>>();
  const [error,setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  function retry() {
    setError(false);
    setData(undefined);
    setAttempt(n=>n+1);
    Array.from(document.querySelectorAll<HTMLInputElement>('.section-search input, .topic-search input'))
      .find(field => field.getClientRects().length)?.focus({preventScroll:true});
  }
  const tryAgain = <button type="button" onClick={retry} className="min-h-[44px] px-2 font-bold underline">Retry directory search</button>;
  const [limit,setLimit] = useState(6);
  const ready = query.trim().length >= 2;
  useEffect(()=>{
    if (!ready || data) return;
    setError(false);
    let active = true;
    const timer = window.setTimeout(()=>{
      readDirectory().then(next=>{if(active) setData(next);}).catch(()=>{if(active) setError(true);});
    },150);
    return ()=>{active=false;window.clearTimeout(timer);};
  },[ready,data,attempt]);
  useEffect(()=>setLimit(6),[query]);
  const matches=useMemo(()=>data && ready ? find(data,query) : [],[data,query,ready]);
  if(!ready) return null;
  if(error) return <p className="jv-find-message" role="alert">Couldn’t load directory results. {tryAgain}</p>;
  if(!data) return <p className="jv-find-message" role="status">Searching JAVLIN…</p>;
  if(!matches.length && !data.partial) return null;
  return <section className="jv-find" aria-labelledby="more-search">
    <h2 id="more-search" aria-live="polite" aria-atomic="true">Across JAVLIN <span>· {matches.length} {matches.length===1 ? "result" : "results"}</span></h2>
    {data.partial && <p role="status">Some sections couldn’t load. {tryAgain}</p>}
    <div>{matches.slice(0,limit).map((hit,i)=>
      <Link key={hit.href+i} href={hit.href}>
        {hit.slug ? <CollegeLogo college={{name:hit.title,slug:hit.slug}} size={36}/> : <Icon name={hit.icon}/>}<span><strong>{hit.title}</strong>
          <small><b className={hit.group==="Pulse" ? "pulse-name" : ""}>{hit.group}</b>{hit.detail && " · "+hit.detail}</small>
        </span><Icon name="arrow"/>
      </Link>)}</div>
    {limit < matches.length && <button onClick={()=>setLimit(n=>n+12)}>Show more results</button>}
  </section>;
}
