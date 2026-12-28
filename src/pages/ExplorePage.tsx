import CollegeLogo from "../components/CollegeLogo";
import { CampusCover } from "../components/CampusGallery";
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../components/Icon";
import PageShell from "../components/PageShell";
import { Link, useLocation } from "../lib/router";
import { getColleges, getMentors, getVideos, type CollegeRecord, type MentorRecord, type VideoRecord } from "../lib/dataAccess";
import { buildCollegeSearchIndex, searchColleges, normalize } from "../lib/collegeSearch";
import { getYouTubeEmbedUrl, getYouTubeThumbnailUrl, sanitizeExternalUrl, sanitizeYouTubeUrl } from "../lib/urlSafety";
import "./directory.css";

const destinations = [
  { href: "/explore", title: "College directory", label: "Overview", icon: "compass", hint: "Search colleges, videos or mentors" },
  { href: "/colleges", title: "Colleges", label: "Colleges", icon: "building", hint: "Search college, city or course" },
  { href: "/college-videos", title: "College Videos", label: "Videos", icon: "play", hint: "Search video, college or topic" },
  { href: "/mentors", title: "Meet Mentors", label: "Mentors", icon: "users", hint: "Search mentor, college or expertise" },
];
const categories: Record<string, string> = {
  college_review: "College reviews", campus_tour: "Campus tours", student_interview: "Student interviews",
  podcast: "Podcasts", cuet_guidance: "CUET guidance", campus_story: "Campus stories",
};
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort();
const pageSize = 24;

function Photo({ src, fallback, label, icon }: {src?: string | null; fallback?: string | null; label: string; icon: string}) {
  const [attempt, setAttempt] = useState(0);
  const url = [sanitizeExternalUrl(src),sanitizeExternalUrl(fallback)].filter(Boolean)[attempt];
  if (!url) return <span className="dir-fallback" aria-hidden="true">
    <Icon name={icon}/><b>{label.split(/\s+/).filter(Boolean).slice(0,3).map(x => x[0]).join("").toUpperCase()}</b>
  </span>;
  return <img src={url} alt="" loading="lazy" decoding="async" onError={() => setAttempt(attempt+1)}/>;
}

// A text alternative to paging through hundreds of photo cards.
function CollegeIndex({colleges}:{colleges:CollegeRecord[]}) {
  const groups = useMemo(()=>{
    const rows = new Map<string,CollegeRecord[]>();
    for (const college of colleges) {
      const letter = college.name.trim()[0]?.toUpperCase() || "#";
      if (!rows.has(letter)) rows.set(letter,[]);
      rows.get(letter)!.push(college);
    }
    return [...rows].sort(([a],[b])=>a.localeCompare(b));
  },[colleges]);
  return <details className="college-index">
    <summary>All colleges A–Z ({colleges.length})</summary>
    <nav aria-label="Alphabetical index of colleges">
      {groups.map(([letter,items])=><details key={letter}>
        <summary>{letter} <small>{items.length}</small></summary>
        <ul>{items.map(c=><li key={c.id}><Link href={"/explore/"+c.slug}><CollegeLogo college={c} size={30}/>{c.name}</Link></li>)}</ul>
      </details>)}
    </nav>
  </details>;
}

function Mentor({ item }: {item: MentorRecord}) {
  const profile = sanitizeExternalUrl(item.profileUrl);
  const contact = sanitizeExternalUrl(item.contactUrl);
  const [expanded, setExpanded] = useState(false);
  return (
    <article className="dir-mentor">
      <div className="dir-person">
        <div><Photo src={item.photoUrl} label={item.name} icon="user" /></div>
        <div><h3>{item.name}</h3><p>{item.role || item.course || "Mentor"}</p></div>
      </div>
      <p>{[item.college, item.year].filter(Boolean).join(" · ")}</p>
      {item.expertise && <strong>{item.expertise}</strong>}
      {expanded && <div className="dir-bio">
        {item.course && item.role && <b>{item.course}</b>}
        <p>{item.bio}</p>
      </div>}
      <div className="dir-mentor-links">
        {item.bio && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show less" : "About"} <Icon name="chevron-down" />
        </button>}
        {profile && <a href={profile} target="_blank" rel="noreferrer">Profile <Icon name="external" /></a>}
        {contact && contact !== profile && <a href={contact} target="_blank" rel="noreferrer">Contact <Icon name="arrow" /></a>}
      </div>
    </article>
  );
}

function VideoDialog({ video, close }: {video: VideoRecord; close: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const embed = getYouTubeEmbedUrl(video.youtubeUrl);
  const watch = sanitizeYouTubeUrl(video.youtubeUrl);
  return <dialog ref={ref} className="dir-player" aria-labelledby="video-heading"
    onCancel={close} onClick={e => { if (e.target === ref.current) close(); }}>
    <div>
      <header><h2 id="video-heading">{video.title}</h2><button type="button" onClick={close} aria-label="Close video"><Icon name="close"/></button></header>
      {embed && <iframe title={video.title} src={embed} allow="fullscreen; picture-in-picture" allowFullScreen />}
      {video.description && <p>{video.description}</p>}
      {watch && <a href={watch} target="_blank" rel="noreferrer">Watch on YouTube <Icon name="external"/></a>}
    </div>
  </dialog>;
}

export default function ExplorePage({path}: {path: string}) {
  const {search, navigate} = useLocation();
  const current = destinations.find(d => d.href === path) ?? destinations[0];
  const overview = path === "/explore";
  const [query, setQuery] = useState(new URLSearchParams(search).get("q") ?? "");
  const [colleges, setColleges] = useState<CollegeRecord[]>([]);
  const [mentors, setMentors] = useState<MentorRecord[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [playing, setPlaying] = useState<VideoRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [limit, setLimit] = useState(pageSize);
  const [area, setArea] = useState("");
  const [type, setType] = useState("");
  const [campus, setCampus] = useState("");
  const [sort, setSort] = useState("name");
  const [category, setCategory] = useState("");
  useEffect(() => {
    const legacy: Record<string,string> = { "#du-unfiltered":"/college-videos", "#mentors":"/mentors", "#reviews":"/college-reviews", "#college-directory":"/colleges" };
    const redirect = legacy[window.location.hash];
    if (overview && redirect) navigate(redirect + window.location.search, {replace:true});
    setQuery(new URLSearchParams(search).get("q") ?? "");
  }, [overview, navigate, search]);

  useEffect(() => {
    let alive = true;
    const tasks: Promise<void>[] = [];
    const failures: string[] = [];
    if (overview || path === "/colleges") tasks.push(getColleges().then(r => {
      if (r.error) failures.push("colleges");
      if (alive) setColleges(r.data);
    }));
    if (overview || path === "/mentors") tasks.push(getMentors().then(r => {
      if (r.error) failures.push("mentors");
      if (alive) setMentors(r.data);
    }));
    if (overview || path === "/college-videos") tasks.push(getVideos().then(r => {
      if (r.error) failures.push("videos");
      if (alive) setVideos(r.data);
    }));
    void Promise.all(tasks).then(() => { if (alive) { setLoading(false); setErrors(failures); } });
    return () => { alive = false; };
  }, [overview,path]);
  useEffect(() => setLimit(pageSize), [query,area,type,campus,sort,category]);

  const index = useMemo(() => buildCollegeSearchIndex(colleges), [colleges]);
  const filtered = useMemo(() => {
    const matched = query.trim() ? searchColleges(index,query.trim(),colleges.length).map(m => m.college) : colleges;
    const list = matched.filter(c => (!area || c.academicAreas.includes(area)) && (!type || type === c.type) && (!campus || c.campus === campus));
    if (overview && !query.trim()) return list.sort((a,b) => Number(!!b.heroImageUrl)-Number(!!a.heroImageUrl));
    if (sort === "recent") return list.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    if (sort === "location") return list.sort((a,b) => a.location.localeCompare(b.location));
    return list;
  }, [query,overview,index,colleges,area,type,campus,sort]);
  const terms = normalize(query).split(" ");
  function matches(...values: (string | null | undefined)[]) {
    const text = normalize(values.join(" "));
    return terms.every(t => text.includes(t));
  }
  const people = mentors.filter(m => matches(m.name,m.college,m.course,m.expertise,m.role,m.bio,m.year));
  const clips = videos.filter(v => (!category || v.category === category) &&
    matches(v.title,v.college,v.description,categories[v.category],v.category));
  const counts = [0,filtered.length,clips.length,people.length];
  const count = overview ? counts.reduce((sum,n) => sum+n,0) : counts[destinations.indexOf(current)];
  function heading(i: number) {
    return <header className="dir-subhead">
      <h2>{destinations[i].title} <span>{counts[i]}</span></h2>
      {overview && <Link href={destinations[i].href + (query.trim() ? "?q=" + encodeURIComponent(query.trim()) : "")}>
        View all <Icon name="arrow" />
      </Link>}
    </header>;
  }
  function filter(label: string, value: string, setter: (v: string)=>void, options: string[]) {
    return <select aria-label={label} value={value} onChange={e=>setter(e.target.value)}>
      <option value="">{label}</option>
      {options.map(x=><option key={x} value={x}>{x}</option>)}
    </select>;
  }
  function reset() {
    setQuery(""); setType(""); setArea(""); setCampus(""); setCategory(""); setSort("name");
  }
  return <PageShell title={current.title+" | JAVLIN"} description="Explore colleges, watch college videos and meet student mentors.">
    <div className={overview ? "directory is-overview" : "directory"}>
      <header className="dir-top">
        <h1>{current.title}</h1>
        <nav aria-label="College directory">
          {destinations.map(d => <Link key={d.href} href={d.href} aria-current={path === d.href ? "page" : undefined}><Icon name={d.icon} /> {d.label}</Link>)}
        </nav>
        <label className="dir-search"><Icon name="search" />
          <input type="search" placeholder={current.hint} aria-label={current.hint} value={query} onChange={e=>setQuery(e.target.value)} />
        </label>
      </header>
      {!loading && path === "/colleges" && <div className="dir-controls">
        {filter("All campuses",campus,setCampus,unique(colleges.map(c=>c.campus)))}
        {filter("All subjects",area,setArea,unique(colleges.flatMap(c=>c.academicAreas)))}
        {filter("All types",type,setType,unique(colleges.map(c=>c.type)))}
        <select aria-label="Sort colleges" value={sort} onChange={e=>setSort(e.target.value)}>
          <option value="name">{query.trim() ? "Best match" : "Name A–Z"}</option>
          <option value="location">Location</option><option value="recent">Newest first</option>
        </select>
      </div>}
      {!loading && path === "/college-videos" && <div className="dir-genres">
        {["",...unique(videos.map(v=>v.category))].map(c=><button key={c} aria-pressed={c===category}
          onClick={()=>setCategory(c)}>{categories[c] || c.replace(/_/g," ") || "All videos"}</button>)}
      </div>}
      {loading ? <div className="dir-grid mt-4" role="status"><span className="sr-only">Loading directory…</span>
        {[0,1,2,3].map(n=><div className="skeleton-shimmer h-36 rounded-xl" key={n} />)}
      </div> : <>
        {errors.length > 0 && <p role="alert">Couldn’t load {errors.join(", ")}. Please try again.</p>}
        {!overview && <div className="dir-count" role="status">{count} {count === 1 ? "result" : "results"}
          {(query || type || area || campus || category || sort!=="name") && <button onClick={reset}>Clear filters</button>}
        </div>}
        {!count && !errors.length && <div className="dir-empty"><p>No results found.</p><button onClick={reset}>Clear search and filters</button></div>}
        {!!filtered.length && <section>
          {overview ? heading(1) : <h2 className="sr-only">Matching colleges</h2>}
          <div className="dir-grid">
            {filtered.slice(0,overview ? 4 : limit).map(c=><Link className="dir-card" key={c.id} href={"/explore/"+c.slug}>
              <div className="dir-photo"><CampusCover college={c}/></div>
              <div className="dir-copy"><div className="college-identity"><CollegeLogo college={c} size={38}/><h3>{c.name}</h3></div><p><Icon name="map-pin" />{c.location || c.campus || c.type}</p></div>
            </Link>)}
          </div>
        </section>}
        {!!clips.length && <section>
          {overview ? heading(2) : <h2 className="sr-only">Matching videos</h2>}
          <div className="dir-grid">
            {clips.slice(0,overview ? 4 : limit).map(v=><button type="button" className="dir-card dir-video" key={v.id} onClick={()=>setPlaying(v)}>
              <div className="dir-photo">
                <Photo src={getYouTubeThumbnailUrl(v.youtubeUrl,v.thumbnail)} fallback={v.collegePhoto} label={v.college || v.title} icon="play"/>
                <span className="dir-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 4v16l14-8z" fill="currentColor"/></svg></span>
                {v.duration && <small>{v.duration}</small>}
              </div>
              <div className="dir-copy"><h3>{v.title}</h3><p>{v.college || categories[v.category] || "College video"}</p></div>
            </button>)}
          </div>
        </section>}
        {!!people.length && <section>
          {overview ? heading(3) : <h2 className="sr-only">Matching mentors</h2>}
          <div className="dir-grid dir-people">
            {people.slice(0,overview ? 4 : limit).map(m=><Mentor key={m.id} item={m}/>)}
          </div>
        </section>}
        {!overview && count>limit && <button className="dir-more" onClick={()=>setLimit(limit+pageSize)}>Show more ({count-limit})</button>}
        {path==="/colleges" && !query && !area && !campus && !type && colleges.length>0 && <CollegeIndex colleges={colleges}/>}
      </>}
      {playing && <VideoDialog video={playing} close={()=>setPlaying(null)}/>}
    </div>
  </PageShell>;
}
