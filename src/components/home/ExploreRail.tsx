import {useEffect,useRef,useState} from "react";
import {getColleges,getOpportunities,type CollegeRecord,type OpportunityRecord} from "../../lib/dataAccess";
import {getPublishedEvents} from "../../lib/eventsAccess";
import {sections,campusLinks} from "../../lib/discoveryLinks";
import {deadlineInstant,eventRegistrationClosed,formatDeadlineInIst} from "../../lib/deadline";
import {modeOf} from "../../lib/applications/mode";
import {sanitizeExternalUrl} from "../../lib/urlSafety";
import {Link} from "../../lib/router";
import {useCompetitionProgress} from "../../hooks/useCompetitionProgress";
import CollegeLogo from "../CollegeLogo";
import OrganizationMark from "../OrganizationMark";
import EntryButton from "../opportunities/EntryButton";
import Icon from "../Icon";

const tabs=[...sections.slice(0,5),campusLinks[0]];
const kinds=["internship","competition","certification","research","event","college"] as const;
type Item={id:string;title:string;name:string;logo?:string|null;info:string;href:string;action:string;target?:string;college?:CollegeRecord;opportunity?:OpportunityRecord};
const due=(end:number|null)=>end?"By "+formatDeadlineInIst(end):"No deadline listed";

async function previews(kind:typeof kinds[number]):Promise<Item[]>{
  if(kind==="college"){
    const r=await getColleges();
    if(r.error)throw Error();
    return r.data.slice(0,12).map(college=>({
      id:college.id,title:college.name,name:college.campus,info:college.location,college,href:"/explore/"+college.slug,action:"View college"
    }));
  }
  if(kind==="event"){
    const r=await getPublishedEvents();
    if(r.status!=="ok")throw Error();
    return r.events.filter(e=>!eventRegistrationClosed(e)).slice(0,12).map(e=>({
      id:e.id,title:e.title,name:e.organizer,logo:e.organizationLogoUrl,href:"/events?event="+encodeURIComponent(e.id),
      info:due(deadlineInstant(null,e.registrationDeadline)),action:e.ticketUrl?"Register now":"View event",target:sanitizeExternalUrl(e.ticketUrl)||undefined
    }));
  }
  const r=await getOpportunities(kind);
  if(r.error)throw Error();
  return r.data.slice(0,12).map(item=>({
    id:item.id,title:item.title,name:item.organization,logo:item.organizationLogoUrl,href:"/opportunities/"+item.id,
    opportunity:item,info:due(deadlineInstant(item.deadlineAt,item.deadline)),
    target:kind==="internship" && modeOf(item.applicationMode)==="javlin" ? "/apply/"+item.id : sanitizeExternalUrl(item.applicationUrl)||undefined,
    action:kind==="competition"?"Register now":kind==="certification"?"View course":"Apply now"
  }));
}

export default function ExploreRail(){
  const [pause,toggle]=useState(false);
  return <div className="jv-discover">
    <button className="rail-pause" type="button" onClick={()=>toggle(!pause)}>{pause?"Resume previews":"Pause previews"}</button>
    {tabs.map((item,i)=><Category key={item.href} tab={i} pause={pause}/>)}
  </div>;
}
function Category({tab,pause}:{tab:number;pause:boolean}){
  const [rows,save]=useState<Item[]|null>();
  const rail=useRef<HTMLDivElement>(null);
  const category=tabs[tab];
  const progress=useCompetitionProgress(kinds[tab]);
  useEffect(()=>{
    let current=true;
    if(rows===undefined)void previews(kinds[tab]).catch(()=>null).then(list=>{if(current)save(list);});
    return ()=>{current=false;};
  },[tab,rows]);
  useEffect(()=>{
    const el=rail.current;
    if(!el||pause||!rows||rows.length<2)return;
    const motion=matchMedia("(prefers-reduced-motion:reduce)");
    let visible=false,until=0;
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});
    observer.observe(el);
    const hold=()=>{until=Date.now()+9000;};
    el.addEventListener("pointerdown",hold);
    const timer=setInterval(()=>{
      if(document.hidden||motion.matches||!visible||Date.now()<until||el.scrollWidth<=el.clientWidth||
        el.parentElement?.matches(":focus-within")||matchMedia("(hover:hover)").matches&&el.matches(":hover")||document.querySelector('[aria-modal="true"]'))return;
      if(el.scrollLeft+el.clientWidth>=el.scrollWidth-2)el.scrollTo({left:0,behavior:"smooth"});
      else move(1);
    },4800+tab*260);
    return ()=>{clearInterval(timer);observer.disconnect();el.removeEventListener("pointerdown",hold);};
  },[rows,pause,tab]);
  function move(direction:number){
    const el=rail.current;
    if(el)el.scrollBy({left:direction*((el.firstElementChild?.clientWidth||270)+10),behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"});
  }
  return <section className="preview-category">
    <div className="discover-end">
      <h3><Link href={category.href}><Icon name={category.icon}/>{category.label}</Link></h3>
      <div><Link href={category.href} aria-label={"View all "+category.label}>View all</Link>
      {!!rows && rows.length>1 && <>
        <button type="button" aria-label={"Previous "+category.label} onClick={()=>move(-1)}><Icon name="arrow-left"/></button>
        <button type="button" aria-label={"Next "+category.label} onClick={()=>move(1)}><Icon name="arrow"/></button>
      </>}
      </div>
    </div>
    <div className="discover-strip" key={tab} ref={rail} data-swipe-ignore aria-label={category.label} role="region">
      {rows===undefined?<p role="status">Loading {category.label.toLowerCase()}…</p>:
        rows===null?<p role="alert">Couldn’t load previews. <button onClick={()=>save(undefined)}>Try again</button></p>:
        !rows.length?<p>No open {category.label.toLowerCase()} right now.</p>:
        rows.map(row=>{
          const item=row.opportunity;
          return <article key={row.id}>
            <div>{row.college?<CollegeLogo college={row.college} size={34}/>:<OrganizationMark name={row.name} logo={row.logo} className="h-9 w-9 rounded-full"/>}
              <div><small>{row.name}</small><Link href={row.href}>{row.title}</Link></div>
              <Link className="discover-full" aria-label={"View full details for "+row.title} title="View full details" href={row.href}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>
              </Link>
            </div>
            <div className="discover-info"><span>{row.info}</span>
              {item?.category==="competition" && item.teamFormationEnabled ?
                <EntryButton item={item} progress={progress[row.id]} label="Register now"/> :
                row.target?.startsWith("http")?<a href={row.target} target="_blank" rel="noreferrer">{row.action}<Icon name="external"/></a>:
                  <Link href={row.target||row.href}>{row.action}</Link>}
            </div>
          </article>;
        })}
    </div>
  </section>;
}
