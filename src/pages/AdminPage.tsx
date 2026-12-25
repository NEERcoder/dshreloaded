import { deadlineInstant } from "../lib/deadline";
import OrganizationPicker from "../components/admin/OrganizationPicker";
import { FormEvent, useEffect, useRef, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import StarRating from "../components/StarRating";
import PulseAdmin from "../components/admin/PulseAdmin";
import BadgeManager from "../components/admin/BadgeManager";
import PosterCropStudio from "../components/admin/PosterCropStudio";
import RoundsEditor from "../components/admin/RoundsEditor";
import CompetitionRegistrationsPanel from "../components/admin/CompetitionRegistrationsPanel";
import PushBroadcastPanel from "../components/admin/PushBroadcastPanel";
import ApplicationMethodEditor from "../components/admin/ApplicationMethodEditor";
import InternshipApplicationsPanel from "../components/admin/InternshipApplicationsPanel";
import { adminGetQuestions, adminReplaceQuestions } from "../lib/applicationAccess";
import { validateCompanyUrl, type ApplicationMode } from "../lib/applications/mode";
import { draftFromServer, validateDrafts, type DraftQuestion } from "../lib/applications/questions";
import { CircleAdminSection, EventManager } from "../components/admin/SectionAdminPanels";
import { isHackathonListing } from "../lib/opportunityKind";
import { friendlyAuthError } from "../lib/authErrors";
import {
  deleteOpportunity,
  deleteReview,
  deleteMentor,
  deleteVideo,
  deleteTeamMember,
  deleteTeamRole,
  getAdminOpportunities,
  getAdminReviews,
  getAdminMentors,
  getAdminVideos,
  getAdminTeamMembers,
  getAdminTeamRoles,
  getAdminPulsePosts,
  getAdminHomepageAnimations,
  setActiveHomepageAnimation,
  setHomepageAnimationEnabled,
  deleteHomepageAnimation,
  uploadHomepageAnimation,
  getColleges,
  moderateReview,
  saveOpportunity,
  saveMentor,
  saveVideo,
  saveTeamMember,
  saveTeamRole,
  uploadMentorPhoto,
  uploadOpportunityPoster,
  uploadCollegeImage,
  saveCollegeImage,
  isListingOpen,
  type CollegeRecord,
  type OpportunityInput,
  type OpportunityRecord,
  type PulsePostRecord,
  type HomepageAnimationRecord,
  type ReviewRecord,
  type MentorRecord,
  type VideoRecord,
  type TeamMemberRecord,
  type TeamRoleRecord,
  opportunitiesStreamAvailable,
} from "../lib/dataAccess";
import { supabase } from "../lib/supabase";
import { sanitizeYouTubeUrl, getYouTubeThumbnailUrl } from "../lib/urlSafety";
import { isoToIstWallClock, istWallClockToIso } from "../lib/deadline";

const blankOpportunity: OpportunityInput = {
  title: "",
  organization: "",
  category: "internship",
  description: "",
  eligibility: "",
  field: "",
  stream: "",
  eligibleCourses: [],
  location: "",
  mode: "",
  stipend: "",
  duration: "",
  deadline: "",
  applicationUrl: "",
  applicationMode: "external",
  imageUrl: "",
  status: "published",
  featured: false,
  teamFormationEnabled: false,
  minTeamSize: null,
  maxTeamSize: null,
  deadlineAt: null,
  startAt: null,
  prizeAmount: null,
  rewards: "",
  rounds: [],
  posterCrop: null,
  organizerEmail: "",
  organizerWhatsapp: "",
  organizerWebsite: "",
};

const blankMentor: Omit<MentorRecord, "id"> = {
  name: "",
  photoUrl: null,
  college: "",
  course: "",
  year: "",
  bio: "",
  role: "Senior Mentor",
  expertise: "",
  profileUrl: null,
  contactUrl: null,
  active: true,
  sortOrder: 0,
};

const blankVideo: Omit<VideoRecord, "id"> = {
  title: "",
  youtubeUrl: "",
  thumbnail: null,
  category: "college_review",
  collegeId: null,
  college: null,
  description: "",
  duration: "",
  featured: false,
  active: true,
  sortOrder: 0,
  publishedAt: null,
};

const blankRole: Omit<TeamRoleRecord, "id"> = {
  title: "",
  slug: "",
  shortDescription: "",
  fullDescription: "",
  responsibilities: [],
  requirements: [],
  benefits: [],
  workMode: "Remote · Part-time",
  duration: "3 Months",
  googleFormUrl: "",
  isOpen: true,
};

const blankMember: Omit<TeamMemberRecord, "id"> = {
  name: "",
  photoUrl: null,
  role: "",
  college: "",
  course: "",
  shortBio: "",
  linkedinUrl: null,
};

import { useAuth } from "../context/AuthContext";
import { Link } from "../lib/router";

export default function AdminPage() {
  const { user, isAdmin, loading, signOut } = useAuth();

  if (loading) {
    return (
      <PageShell title="Admin | JAVLIN" backgroundPreset="admin">
        <div className="container-px py-10 text-center text-sm font-semibold text-ink-500 animate-pulse">
          Verifying credentials…
        </div>
      </PageShell>
    );
  }

  // Not authenticated -> show Supabase Auth login
  if (!user) {
    return <AdminLogin />;
  }

  // Authenticated, but not an authorized admin in public.admin_users
  if (!isAdmin) {
    return <NotAuthorized email={user.email} onSignOut={signOut} />;
  }

  // Authenticated AND authorized admin
  return <AdminDashboard email={user.email || "Authorized Admin"} onSignOut={signOut} />;
}

function AdminLogin() {
  const { refreshAdminStatus } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) {
      setMessage("Supabase authentication is not configured.");
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const result = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (result.error) {
        // Through the shared translator, like every other sign-in form. This
        // one printed `result.error.message` verbatim — the raw GoTrue string,
        // on the form that gates the privileged workspace.
        setMessage(friendlyAuthError(result.error.message));
        setSubmitting(false);
        return;
      }
      if (result.data?.user) {
        await refreshAdminStatus();
      }
    } catch (err) {
      setMessage(friendlyAuthError(err instanceof Error ? err.message : null));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PageShell title="Admin sign in | JAVLIN" backgroundPreset="admin">
      <section className="container-px py-10 sm:py-14">
        <div className="mx-auto max-w-md">
          <p className="eyebrow">PROTECTED WORKSPACE</p>
          <h1 className="page-title mt-3">Admin sign in</h1>
          <p className="mt-4 text-sm leading-relaxed text-ink-500">
            Use your authorised JAVLIN account to manage the platform.
          </p>
          <form onSubmit={submit} className="card mt-8 p-6">
            <label className="field-label" htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              required
              disabled={submitting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="admin@javlin.space"
            />
            <label className="field-label mt-4" htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              disabled={submitting}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="••••••••"
            />
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary mt-5 w-full justify-center disabled:opacity-60"
            >
              {submitting ? "Verifying…" : "Sign in to Admin"}
            </button>
            {message && (
              <div role="alert" className="mt-4 rounded-xl border border-brand-red/20 bg-brand-red-soft p-3 text-xs font-bold text-brand-red-ink">
                {message}
              </div>
            )}
          </form>

          <div className="mt-6 text-center">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-500 hover:text-brand-blue">
              <Icon name="arrow-left" className="h-3.5 w-3.5" /> Return to JAVLIN Homepage
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

function NotAuthorized({ email, onSignOut }: { email?: string; onSignOut: () => void }) {
  return (
    <PageShell title="Admin access denied | JAVLIN" backgroundPreset="admin">
      <section className="container-px py-10 sm:py-14">
        <div className="mx-auto max-w-lg text-center">
          <span className="inline-block rounded-full bg-brand-red/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-brand-red-ink">
            ACCESS DENIED
          </span>
          <h1 className="page-title mt-4">
            Admin permission required.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-ink-600">
            You are authenticated{email ? ` as ${email}` : ""}, but this account does not have admin access.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/" className="btn-secondary w-full sm:w-auto">
              Return to Homepage
            </Link>
            <button className="btn-ghost w-full sm:w-auto text-brand-red-ink hover:bg-brand-red-soft" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

/**
 * The eight redesigned destinations, then the content types that already had a
 * panel. Every one of them manages rows in the tables the site already has —
 * the destination sections are views onto the same `opportunities` table, not
 * eight parallel ones.
 */
type TabType =
  | "overview"
  | "internships"
  | "applications"
  | "certifications"
  | "research"
  | "competitions"
  | "events"
  | "hackathons"
  | "circle"
  | "pulse"
  | "opportunities"
  | "registrations"
  | "reviews"
  | "mentors"
  | "videos"
  | "team_roles"
  | "team_members"
  | "colleges"
  | "animations"
  | "push"
  | "badges";

type WorkspaceItem = { key: TabType; label: string; icon: string; count?: number };
type WorkspaceGroup = { title: string; items: WorkspaceItem[] };

function AdminDashboard({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [tab, setTab] = useState<TabType>("overview");
  const [menu, showMenu] = useState(false);
  const [find, search] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [colleges, setColleges] = useState<CollegeRecord[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [mentors, setMentors] = useState<MentorRecord[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [pulsePosts, setPulsePosts] = useState<PulsePostRecord[]>([]);
  const [teamRoles, setTeamRoles] = useState<TeamRoleRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberRecord[]>([]);
  const [animations, setAnimations] = useState<HomepageAnimationRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  // The destination sections are slices of the one `opportunities` table. The
  // hackathon slice is the same reading the public page uses, so what an admin
  // files here is exactly what appears there.
  const competitions = opportunities.filter((item) => item.category === "competition");
  const hackathons = competitions.filter((item) => isHackathonListing(item));
  const countByCategory = (category: OpportunityRecord["category"]) =>
    opportunities.filter((item) => item.category === category).length;

  async function refresh() {
    setLoading(true);
    const [colRes, oppRes, revRes, menRes, vidRes, pulseRes, rolRes, memRes, animRes] = await Promise.all([
      getColleges(),
      getAdminOpportunities(),
      getAdminReviews(),
      getAdminMentors(),
      getAdminVideos(),
      getAdminPulsePosts(),
      getAdminTeamRoles(),
      getAdminTeamMembers(),
      getAdminHomepageAnimations(),
    ]);
    setFailed([colRes,oppRes,revRes,menRes,vidRes,pulseRes,rolRes,memRes,animRes].some(r=>!!r.error));
    setLoading(false);
    setColleges(colRes.data);
    setOpportunities(oppRes.data);
    setReviews(revRes.data);
    setMentors(menRes.data);
    setVideos(vidRes.data);
    setPulsePosts(pulseRes.data);
    setTeamRoles(rolRes.data);
    setTeamMembers(memRes.data);
    setAnimations(animRes.data);
  }

  useEffect(() => {
    refresh();
  }, []);

  const pending = reviews.filter(r=>r.status==="pending").length;
  const groups: WorkspaceGroup[] = [
    {title:"Workspace",items:[
      {key:"overview",label:"Overview",icon:"grid"},
      {key:"registrations",label:"Registrations",icon:"users"},
      {key:"applications",label:"Applications",icon:"briefcase"},
      {key:"reviews",label:"Review queue",icon:"star",count:pending},
    ]},
    {title:"Publishing",items:[
      {key:"opportunities",label:"All listings",icon:"book",count:opportunities.length},
      {key:"competitions",label:"Competitions",icon:"trophy",count:competitions.length-hackathons.length},
      {key:"hackathons",label:"Hackathons",icon:"code",count:hackathons.length},
      {key:"internships",label:"Internships",icon:"briefcase",count:countByCategory("internship")},
      {key:"research",label:"Research",icon:"flask",count:countByCategory("research")},
      {key:"certifications",label:"Certifications",icon:"award",count:countByCategory("certification")},
      {key:"events",label:"Events",icon:"calendar"},
    ]},
    {title:"Campus & community",items:[
      {key:"circle",label:"Circle",icon:"users"},
      {key:"pulse",label:"Pulse",icon:"newspaper",count:pulsePosts.length},
      {key:"mentors",label:"Mentors",icon:"handshake",count:mentors.length},
      {key:"videos",label:"College videos",icon:"play",count:videos.length},
      {key:"colleges",label:"College images",icon:"building",count:colleges.length},
    ]},
    {title:"Platform",items:[
      {key:"push",label:"Announcements",icon:"bell"},
      {key:"badges",label:"Badges",icon:"award"},
      {key:"animations",label:"Homepage",icon:"palette"},
      {key:"team_roles",label:"Team roles",icon:"flag",count:teamRoles.length},
      {key:"team_members",label:"Team members",icon:"user",count:teamMembers.length},
    ]},
  ];
  const sections = groups.flatMap(group=>group.items);
  const current = sections.find(item=>item.key===tab)!;
  const matches = (v:string) => v.toLowerCase().includes(find.toLowerCase().trim());
  function pick(next: TabType) {
    setTab(next);
    showMenu(false);
    search("");
    setMessage(null);
    window.history.replaceState(window.history.state,"","#"+next);
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    const read = ()=>setTab(sections.find(item=>item.key===location.hash.slice(1))?.key ?? "overview");
    read();
    window.addEventListener("hashchange",read);
    return ()=>window.removeEventListener("hashchange",read);
  },[]);
  const openListings = opportunities.filter(item=>isListingOpen(item));
  const deadlines = openListings.map(item=>({item,time:deadlineInstant(item.deadlineAt,item.deadline)}))
    .filter(row=>row.time!==null).sort((a,b)=>a.time!-b.time!).slice(0,5);
  return (
    <PageShell title="Admin Dashboard | JAVLIN" backgroundPreset="admin">
      <div className="container-px jv-admin">
        <header className="ops-head">
          <button className="ops-menu" aria-expanded={menu} aria-controls="admin-nav" aria-label="Manage sections" onClick={()=>showMenu(!menu)}>
            <Icon name={menu?"close":"menu"}/> Sections
          </button>
          <div><small>JAVLIN / Admin</small><h1>{current.label}</h1></div>
          <div className="ops-right">
            <Link href="/admin/assessments"><Icon name="monitor"/>Assessments</Link>
            <button disabled={loading} onClick={()=>void refresh()} aria-label="Refresh overview"><Icon className={loading?"animate-spin":""} name="refresh"/></button>
            <button title={email} aria-label="Sign out" onClick={onSignOut}><Icon name="logout"/></button>
          </div>
        </header>
        <div className="ops-layout">
          <aside id="admin-nav" className={"ops-nav"+(menu?" is-open":"")}>
            <label><Icon name="search"/><input type="search" placeholder="Find a section" aria-label="Find a section" value={find} onChange={e=>search(e.target.value)}
              onKeyDown={e=>{if(e.key==="Escape"){search(""); showMenu(false);} if(e.key==="Enter"){const first=sections.find(t=>matches(t.label));if(first)pick(first.key);}}}/></label>
            {groups.map(group=><nav key={group.title} aria-label={group.title}>
              {group.items.some(t=>matches(t.label)) && <small>{group.title}</small>}
              {group.items.filter(t=>matches(t.label)).map(item=><button key={item.key} aria-current={tab===item.key?"page":undefined} onClick={()=>pick(item.key)}>
                <Icon name={item.icon}/>{item.label}{item.count!==undefined && <b>{loading?"…":item.count}</b>}
              </button>)}
            </nav>)}
            {matches("Assessments quizzes interviews") && <Link href="/admin/assessments"><Icon name="monitor"/>Assessments ↗</Link>}
            {!sections.some(t=>matches(t.label)) && !matches("Assessments quizzes interviews") && <p>No matching sections</p>}
          </aside>
          <div className="ops-body" key={tab}>
            {failed && <p className="ax-note" role="alert">Some sections could not load. Refresh to retry.</p>}
            {tab==="overview" && <>
              <section className="ops-hero">
                <small>Workspace</small>
                <h2>What’s happening today</h2>
                <div className="ops-stats">
                  {([{key:"opportunities",label:"Open listings",n:openListings.length},{key:"registrations",label:"Competitions",n:competitions.length},{key:"reviews",label:"Pending reviews",n:pending}] as const).map(x=>
                    <button key={x.key} onClick={()=>pick(x.key)}><b>{loading?"…":x.n}</b>{x.label}</button>)}
                </div>
              </section>
              <section className="ops-shortcuts">
                <button onClick={()=>pick("competitions")}><Icon name="trophy"/>Competitions</button>
                <button onClick={()=>pick("registrations")}><Icon name="users"/>Registrations</button>
                <Link href="/admin/assessments"><Icon name="monitor"/>Quiz & results</Link>
                <button onClick={()=>pick("applications")}><Icon name="briefcase"/>Applications</button>
              </section>
              <section className="ops-deadlines">
                <h2>Closing soon</h2>
                {deadlines.map(({item,time})=><Link key={item.id} href={"/opportunities/"+item.id}>
                  <span><b>{item.title}</b><small>{item.organization}</small></span>
                  <time>{new Date(time!).toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"Asia/Kolkata"})}</time><Icon name="arrow"/>
                </Link>)}
                {!deadlines.length && <p>{loading ? "Loading deadlines…" : "No upcoming deadlines."}</p>}
              </section>
            </>}
            {message && (
              <div role="status" className="ops-alert mb-4 flex items-center justify-between rounded-xl bg-brand-blue-soft px-4 py-3 text-sm font-semibold text-brand-blue">
                <span>{message}</span>
                <button onClick={() => setMessage(null)} className="text-xs font-bold hover:underline">Dismiss</button>
              </div>
            )}

            {tab === "internships" && (
              <OpportunityManager
                items={opportunities.filter((item) => item.category === "internship")}
                lockCategory="internship"
                sectionTitle="Internships"

                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "applications" && <InternshipApplicationsPanel onMessage={setMessage} />}
            {tab === "certifications" && (
              <OpportunityManager
                items={opportunities.filter((item) => item.category === "certification")}
                lockCategory="certification"
                sectionTitle="Certifications"

                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "research" && (
              <OpportunityManager
                items={opportunities.filter((item) => item.category === "research")}
                lockCategory="research"
                sectionTitle="Research"

                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "competitions" && (
              <OpportunityManager
                items={competitions.filter((item) => !isHackathonListing(item))}
                lockCategory="competition"
                sectionTitle="Competitions"

                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "hackathons" && (
              <OpportunityManager
                items={hackathons}
                lockCategory="competition"
                sectionTitle="Hackathons"

                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "events" && <EventManager onSaved={setMessage} />}
            {tab === "circle" && <CircleAdminSection />}
            {tab === "opportunities" && (
              <OpportunityManager
                items={opportunities}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "registrations" && (
              <CompetitionRegistrationsPanel
                competitions={opportunities.filter((item) => item.category === "competition")}
                onSaved={setMessage}
              />
            )}
            {tab === "reviews" && (
              <ReviewManager
                reviews={reviews}
                onUpdated={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "mentors" && (
              <MentorManager
                mentors={mentors}
                colleges={colleges}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "videos" && (
              <VideoManager
                videos={videos}
                colleges={colleges}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "pulse" && (
              <PulseAdmin
                items={pulsePosts}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "team_roles" && (
              <TeamRoleManager
                roles={teamRoles}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "team_members" && (
              <TeamMemberManager
                members={teamMembers}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "colleges" && (
              <CollegeImageManager
                colleges={colleges}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "animations" && (
              <HomepageAnimationManager
                items={animations}
                onSaved={(msg) => { setMessage(msg); refresh(); }}
              />
            )}
            {tab === "push" && <PushBroadcastPanel />}
            {tab === "badges" && <BadgeManager onSaved={(msg) => setMessage(msg)} />}
          </div>
        </div>
      </div>
    </PageShell>
  );
}

// 1. OPPORTUNITY MANAGER
/**
 * The listings manager.
 *
 * Unlocked it is the old all-in-one Opportunities panel. The four destination
 * sections pass `lockCategory`, which filters the list to that category and
 * pins the form's category — an admin editing "Internships" cannot accidentally
 * file a row as a competition, and the list they see is the list the public page
 * will show.
 */
function OpportunityManager({
  items,
  onSaved,
  lockCategory,
  sectionTitle,
}: {
  items: OpportunityRecord[];
  onSaved: (msg: string) => void;
  lockCategory?: OpportunityRecord["category"];
  sectionTitle?: string;
}) {
  const blankSection: OpportunityInput = {
    ...blankOpportunity,
    category: lockCategory ?? blankOpportunity.category,
  };
  const [form, setForm] = useState<OpportunityInput>(blankSection);
  const [editor, showEditor] = useState(false);
  const [query, search] = useState("");
  const [filter, filterBy] = useState("all");
  const visibleItems = items.filter(item=>(filter==="all" || item.status===filter) &&
    [item.title,item.organization,item.field].some(value=>value?.toLowerCase().includes(query.trim().toLowerCase())));
  const [editingId, setEditingId] = useState<string | undefined>();
  const [coursesText, setCoursesText] = useState("");
  const [logoUploading, setLogoUploading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [posterUploading, setPosterUploading] = useState(false);
  // `datetime-local` holds a wall clock, and the wall clock the admin means is
  // IST. Storing the typed text separately keeps the input honest while the
  // ISO instant in `form` is derived from it on submit.
  const [deadlineIst, setDeadlineIst] = useState("");
  const [startIst, setStartIst] = useState("");
  // The Stream select is offered only once migration 016 is applied. Writing a
  // column that does not exist would make the save succeed while silently
  // discarding the choice, which is worse than not offering it.
  const [streamAvailable, setStreamAvailable] = useState(false);
  // Application method (internships only). Questions are edited locally and saved
  // atomically with the internship; see ApplicationMethodEditor.
  const [questionDrafts, setQuestionDrafts] = useState<DraftQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [questionLoadError, setQuestionLoadError] = useState<string | null>(null);
  const [urlTouched, setUrlTouched] = useState(false);
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [draftListError, setDraftListError] = useState<string | null>(null);
  const questionLoadRequest = useRef(0);
  // Normalize category values defensively: the admin destination is authoritative,
  // while unlocked forms may receive legacy/mixed-case category values.
  const isInternshipForm = String(lockCategory ?? form.category).trim().toLowerCase() === "internship";

  useEffect(() => {
    let cancelled = false;
    void opportunitiesStreamAvailable().then((available) => {
      if (!cancelled) setStreamAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handlePosterUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPosterUploading(true);
    const result = await uploadOpportunityPoster(file);
    setPosterUploading(false);
    if (result.data) {
      // A new poster is a different image, so any framing saved against the old
      // one no longer describes it. Clearing it here is what makes the card fall
      // back to plain cover-crop instead of panning across the wrong picture.
      setForm((prev) => ({ ...prev, imageUrl: result.data!, posterCrop: null }));
      onSaved("Poster uploaded successfully. Frame the card crop if needed.");
    } else {
      onSaved(result.error || "Failed to upload poster.");
    }
    event.target.value = "";
  }

  function startEdit(item: OpportunityRecord) {
    showEditor(true);
    window.scrollTo(0,0);
    setEditingId(item.id);
    setForm({
      title: item.title,
      organization: item.organization,
      organizationLogoUrl: item.organizationLogoUrl,
      category: item.category,
      description: item.description,
      eligibility: item.eligibility || "",
      field: item.field || "",
      stream: item.stream || "",
      eligibleCourses: item.eligibleCourses,
      location: item.location || "",
      mode: item.mode || "",
      stipend: item.stipend || "",
      duration: item.duration || "",
      deadline: item.deadline || "",
      applicationUrl: item.applicationUrl || "",
      applicationMode: item.applicationMode === "javlin" ? "javlin" : "external",
      imageUrl: item.imageUrl || "",
      status: item.status,
      featured: item.featured,
      teamFormationEnabled: item.teamFormationEnabled,
      minTeamSize: item.minTeamSize,
      maxTeamSize: item.maxTeamSize,
      deadlineAt: item.deadlineAt ?? null,
      startAt: item.startAt ?? null,
      prizeAmount: item.prizeAmount ?? null,
      rewards: item.rewards ?? "",
      rounds: item.rounds ?? [],
      posterCrop: item.posterCrop ?? null,
      organizerEmail: item.organizerEmail ?? "",
      organizerWhatsapp: item.organizerWhatsapp ?? "",
      organizerWebsite: item.organizerWebsite ?? "",
    });
    setCoursesText(item.eligibleCourses.join(", "));
    setDeadlineIst(isoToIstWallClock(item.deadlineAt));
    setStartIst(isoToIstWallClock(item.startAt));
    setUrlTouched(false);
    setDraftErrors({});
    setDraftListError(null);
    setQuestionLoadError(null);
    const request = ++questionLoadRequest.current;
    setQuestionDrafts([]);
    if (item.category === "internship") {
      setLoadingQuestions(true);
      void adminGetQuestions(item.id).then((r) => {
        if (request !== questionLoadRequest.current) return;
        setLoadingQuestions(false);
        if (r.error) {
          setQuestionLoadError(r.error);
          setQuestionDrafts([]);
          return;
        }
        setQuestionLoadError(null);
        setQuestionDrafts(r.data.map(draftFromServer));
      }).catch((error) => {
        if (request !== questionLoadRequest.current) return;
        setLoadingQuestions(false);
        setQuestionLoadError(error instanceof Error ? error.message : "Could not load application questions.");
        setQuestionDrafts([]);
      });
    } else {
      setLoadingQuestions(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (logoUploading || posterUploading) return;
    const deadlineIso = deadlineIst ? istWallClockToIso(deadlineIst) : null;
    if (deadlineIst && !deadlineIso) {
      onSaved("That registration deadline is not a valid date and time. Use the picker or YYYY-MM-DDTHH:MM.");
      return;
    }
    const startIso = startIst ? istWallClockToIso(startIst) : null;
    if (startIst && !startIso) {
      onSaved("That start date and time is not valid.");
      return;
    }
    // Application method (internships). External needs a valid https URL; JAVLIN needs valid questions.
    const internship = (lockCategory ?? form.category) === "internship";
    const mode: ApplicationMode = internship && form.applicationMode === "javlin" ? "javlin" : "external";
    if (internship && mode === "javlin" && (loadingQuestions || questionLoadError)) {
      onSaved(loadingQuestions
        ? "Wait for application questions to finish loading before saving."
        : "Questions could not be loaded. Retry loading questions before saving.");
      return;
    }
    if (internship && mode === "external") {
      const checked = validateCompanyUrl(form.applicationUrl);
      if (!checked.ok) {
        setUrlTouched(true);
        onSaved(checked.message);
        return;
      }
    }
    if (internship && mode === "javlin") {
      const v = validateDrafts(questionDrafts);
      setDraftErrors(v.errors);
      setDraftListError(v.listError);
      if (v.listError || Object.keys(v.errors).length) {
        onSaved("Fix the highlighted application questions before saving.");
        return;
      }
    }
    if (form.category==="competition" && form.teamFormationEnabled && form.maxTeamSize && (form.minTeamSize ?? 1)>form.maxTeamSize) {
      onSaved("Maximum team size must be at least the minimum.");
      return;
    }
    const payload: OpportunityInput = {
      ...form,
      applicationMode: mode,
      category: lockCategory ?? form.category,
      eligibleCourses: coursesText.split(",").map((s) => s.trim()).filter(Boolean),
      deadlineAt: deadlineIso,
      startAt: startIso,
      rounds: (form.rounds ?? []).filter((round) => round.title.trim() || round.details.trim()),
      prizeAmount: form.prizeAmount === null || Number.isNaN(form.prizeAmount) ? null : form.prizeAmount,
    };
    const result = await saveOpportunity(payload, editingId);
    if (result.error) {
      onSaved(result.error);
    } else {
      showEditor(false);
      setRevision((n) => n + 1);
      let questionNote = "";
      if (internship && mode === "javlin" && result.data) {
        // Only JAVLIN mode writes questions. Switching to external leaves them stored but inert.
        const q = await adminReplaceQuestions(result.data.id, questionDrafts);
        if (q.error) questionNote = ` The internship was saved, but the questions were not: ${q.error} Open it again to retry.`;
      }
      onSaved((editingId ? "Opportunity updated successfully." : "Opportunity created successfully.") + questionNote);
      setQuestionDrafts([]);
      setDraftErrors({});
      setDraftListError(null);
      setUrlTouched(false);
      setForm(blankSection);
      setCoursesText("");
      setDeadlineIst("");
      setStartIst("");
      setEditingId(undefined);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this opportunity?")) return;
    const result = await deleteOpportunity(id);
    onSaved(result.error && /foreign key|internship_applications|violates/i.test(result.error) ? "This internship has applications and cannot be deleted. Close it instead (set status to closed or draft)." : result.error || "Opportunity deleted.");
  }

  return (
    <div>
      <div className="ops-filter">
        <input type="search" className="field-input" aria-label="Search listings" placeholder="Search title, organiser or field" value={query} onChange={e=>search(e.target.value)}/>
        <select className="field-input" aria-label="Listing status" value={filter} onChange={e=>filterBy(e.target.value)}>
          <option value="all">All ({items.length})</option>
          <option value="published">Published</option><option value="draft">Draft</option><option value="closed">Closed</option><option value="archived">Archived</option>
        </select>
        <button type="button" className="btn-primary" aria-expanded={editor} onClick={()=>showEditor(!editor)}>
          <Icon name={editor?"close":"plus"}/>{editor ? "Hide editor" : editingId ? "Resume edit" : "New listing"}
        </button>
      </div>
      {editor && <form onSubmit={submit} className="card mt-4 p-5">
        <h3 className="text-lg font-bold text-ink-900">{editingId ? "Edit" : "Create"} · {sectionTitle ?? "Listing"}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Title</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="field-input" placeholder="e.g. Research Intern" />
          </div>
          <div>
            <label className="field-label" htmlFor="opportunity-category">Category</label>
            {lockCategory ? (
              // The destination owns the category, so the control shows what it
              // is rather than offering seven ways to mis-file the row.
              <input id="opportunity-category" value={lockCategory} disabled className="field-input bg-surface-soft" />
            ) : (
              <select id="opportunity-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as OpportunityRecord["category"] })} className="field-input">
                <option value="internship">Internship</option>
                <option value="competition">Competition</option>
                <option value="research">Research</option>
                <option value="certification">Certification</option>
                <option value="job">Job</option>
                <option value="fellowship">Fellowship</option>
                <option value="scholarship">Scholarship</option>
              </select>
            )}
          </div>
          {isInternshipForm && (
            <div className="sm:col-span-2" data-testid="internship-application-method">
              <ApplicationMethodEditor
                mode={form.applicationMode === "javlin" ? "javlin" : "external"}
                onModeChange={(m) => setForm((current) => ({ ...current, applicationMode: m }))}
                url={form.applicationUrl || ""}
                onUrlChange={(u) => { setUrlTouched(true); setForm((current) => ({ ...current, applicationUrl: u })); }}
                urlTouched={urlTouched}
                drafts={questionDrafts}
                onDraftsChange={(d) => { setQuestionDrafts(d); setDraftErrors({}); setDraftListError(null); }}
                draftErrors={draftErrors}
                listError={draftListError}
                loadingQuestions={loadingQuestions}
                questionLoadError={questionLoadError}
                onRetryQuestions={() => {
                  if (!editingId) return;
                  const request = ++questionLoadRequest.current;
                  setLoadingQuestions(true);
                  setQuestionLoadError(null);
                  void adminGetQuestions(editingId).then((r) => {
                    if (request !== questionLoadRequest.current) return;
                    setLoadingQuestions(false);
                    if (r.error) {
                      setQuestionLoadError(r.error);
                      setQuestionDrafts([]);
                      return;
                    }
                    setQuestionLoadError(null);
                    setQuestionDrafts(r.data.map(draftFromServer));
                  }).catch((error) => {
                    if (request !== questionLoadRequest.current) return;
                    setLoadingQuestions(false);
                    setQuestionLoadError(error instanceof Error ? error.message : "Could not load application questions.");
                  });
                }}
                isEditing={!!editingId}
              />
            </div>
          )}
          <div>
            <label className="field-label">Field / Domain</label>
            <input value={form.field || ""} onChange={(e) => setForm({ ...form, field: e.target.value })} className="field-input" placeholder="e.g. Physics / Data Science" />
          </div>
          {streamAvailable && (
            <div>
              <label className="field-label">Stream</label>
              <select
                value={form.stream || ""}
                onChange={(e) => setForm({ ...form, stream: e.target.value })}
                className="field-input"
              >
                <option value="">Not specified</option>
                <option value="Science">Science</option>
                <option value="Commerce">Commerce</option>
                <option value="Arts">Arts</option>
                <option value="Analytics">Analytics</option>
              </select>
              <p className="mt-1 text-xs text-ink-500">
                Single-select. Drives the Stream filter on Internships, Competitions and Certifications.
              </p>
            </div>
          )}
          <div>
            <label className="field-label">Location</label>
            <input value={form.location || ""} onChange={(e) => setForm({ ...form, location: e.target.value })} className="field-input" placeholder="e.g. Delhi / Remote" />
          </div>
          <div>
            <label className="field-label">Mode</label>
            <input value={form.mode || ""} onChange={(e) => setForm({ ...form, mode: e.target.value })} className="field-input" placeholder="e.g. Remote, On-site, Hybrid" />
          </div>
          <div>
            <label className="field-label">Stipend / Award</label>
            <input value={form.stipend || ""} onChange={(e) => setForm({ ...form, stipend: e.target.value })} className="field-input" placeholder="e.g. ₹10,000 / month or Unpaid" />
          </div>
          <div>
            <label className="field-label">Duration</label>
            <input value={form.duration || ""} onChange={(e) => setForm({ ...form, duration: e.target.value })} className="field-input" placeholder="e.g. 2 Months" />
          </div>
          <div>
            <label className="field-label">Registration Deadline (IST)</label>
            <input
              type="datetime-local"
              value={deadlineIst}
              onChange={(e) => setDeadlineIst(e.target.value)}
              className="field-input"
            />
            <p className="mt-1 text-[11px] leading-snug text-ink-500">
              Exact cut-off in Indian Standard Time. Countdowns and registration locking use this.
            </p>
          </div>
          <div>
            <label className="field-label">Start Date &amp; Time (IST, optional)</label>
            <input
              type="datetime-local"
              value={startIst}
              onChange={(e) => setStartIst(e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Deadline Date only (legacy)</label>
            <input value={form.deadline || ""} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="field-input" placeholder="e.g. 2026-04-15 or Rolling" />
            <p className="mt-1 text-[11px] leading-snug text-ink-500">
              Used when no exact time is set: the listing stays open until 23:59:59 IST on this day.
            </p>
          </div>
          <div>
            <label className="field-label">Prize Amount (₹, optional)</label>
            <input
              type="number"
              min={0}
              step={100}
              value={form.prizeAmount ?? ""}
              onChange={(e) => setForm({ ...form, prizeAmount: e.target.value === "" ? null : Number(e.target.value) })}
              className="field-input"
              placeholder="e.g. 50000"
            />
          </div>
          <div>
            <label className="field-label">Non-monetary Rewards (optional)</label>
            <input
              value={form.rewards ?? ""}
              onChange={(e) => setForm({ ...form, rewards: e.target.value })}
              className="field-input"
              placeholder="e.g. Certificates + Goodies + Mentorship"
            />
            <p className="mt-1 text-[11px] leading-snug text-ink-500">
              Shown with the prize as “₹50,000 + Certificates + Goodies”. Left blank, nothing is invented.
            </p>
          </div>
          <div>
            <label className="field-label">Organizer Email</label>
            <input
              type="email"
              value={form.organizerEmail ?? ""}
              onChange={(e) => setForm({ ...form, organizerEmail: e.target.value })}
              className="field-input"
              placeholder="name@organisation.org"
            />
          </div>
          <div>
            <label className="field-label">Organizer WhatsApp</label>
            <input
              value={form.organizerWhatsapp ?? ""}
              onChange={(e) => setForm({ ...form, organizerWhatsapp: e.target.value })}
              className="field-input"
              placeholder="+91 98XXXXXXXX"
            />
          </div>
          <div>
            <label className="field-label">Official Website / Registration Link</label>
            <input
              type="url"
              value={form.organizerWebsite ?? ""}
              onChange={(e) => setForm({ ...form, organizerWebsite: e.target.value })}
              className="field-input"
              placeholder="https://..."
            />
          </div>
          {!isInternshipForm && (
            <div>
              <label className="field-label">Application URL</label>
              <input type="url" value={form.applicationUrl || ""} onChange={(e) => setForm({ ...form, applicationUrl: e.target.value })} className="field-input" placeholder="https://..." />
            </div>
          )}
          <div>
            <label className="field-label">Eligible Courses (comma-separated)</label>
            <input value={coursesText} onChange={(e) => setCoursesText(e.target.value)} className="field-input" placeholder="BSc Physics, BSc Chem, BTech" />
          </div>
          <div>
            <label className="field-label">Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as OpportunityRecord["status"] })} className="field-input">
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <label className="field-label mt-4">Description</label>
        <textarea required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="field-input min-h-24" placeholder="Detailed description..." />

        <div className="mt-4">
          <OrganizationPicker name={form.organization} logo={form.organizationLogoUrl} revision={revision}
            onChange={(organization, organizationLogoUrl) => setForm((prev) => ({ ...prev, organization, organizationLogoUrl }))}
            busy={logoUploading} setBusy={setLogoUploading} />
        </div>
        {/* Poster Upload */}
        <div className="mt-5">
          <p className="field-label">Opportunity poster · 1080 × 1350 recommended for Trending</p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start">
            {form.imageUrl ? (
              <div className="relative w-40 shrink-0">
                <img src={form.imageUrl} alt="Poster preview" className="w-40 h-28 object-cover rounded-xl border border-surface-border shadow-soft" />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, imageUrl: "" })}
                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-brand-red text-brand-navy flex items-center justify-center shadow-soft"
                  title="Remove image"
                >
                  <Icon name="close" className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="w-40 h-28 shrink-0 rounded-xl border-2 border-dashed border-surface-border bg-surface-soft flex flex-col items-center justify-center gap-1 text-xs text-ink-500">
                <Icon name="image" className="h-6 w-6" />
                No poster
              </div>
            )}
            <div className="flex flex-col gap-2">
              <label className={`btn-ghost cursor-pointer text-xs ${posterUploading ? "opacity-60 pointer-events-none" : ""}`}>
                {posterUploading ? (
                  <>
                    <Icon name="loader" className="h-4 w-4 animate-spin" /> Uploading…
                  </>
                ) : (
                  <>
                    <Icon name="upload" className="h-4 w-4" /> {form.imageUrl ? "Replace Poster" : "Upload Poster"}
                  </>
                )}
                <input type="file" accept="image/*" className="sr-only" onChange={handlePosterUpload} disabled={posterUploading} />
              </label>
              <p className="text-xs text-ink-500">Or paste a URL below</p>
              <input
                type="url"
                value={form.imageUrl || ""}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                className="field-input text-xs"
                placeholder="https://... (optional)"
              />
            </div>
          </div>
        </div>

        {/* Card crop over the original poster */}
        <div className="mt-4">
          <PosterCropStudio
            key={`${editingId ?? "new"}:${form.imageUrl || "none"}`}
            imageUrl={form.imageUrl || ""}
            crop={form.posterCrop ?? null}
            onChange={(posterCrop) => setForm((prev) => ({ ...prev, posterCrop }))}
          />
        </div>

        {form.category === "competition" && (
          <div className="mt-5">
            <RoundsEditor rounds={form.rounds ?? []} onChange={(rounds) => setForm({ ...form, rounds })} />
          </div>
        )}

        {/* Featured + Team Formation */}
        <div className="mt-5 flex flex-col gap-3">
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
            <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} />
            Mark as Featured Opportunity
          </label>

          {form.category==="competition" && <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
            <input
              type="checkbox"
              checked={form.teamFormationEnabled}
              onChange={(e) => setForm({ ...form, teamFormationEnabled: e.target.checked })}
            />
            Register participants on JAVLIN
          </label>}
          {form.category==="competition" && form.teamFormationEnabled && <p className="text-xs text-ink-600">
            {form.minTeamSize && form.minTeamSize>1 ? "Teams register automatically at "+form.minTeamSize+" members." :
              form.maxTeamSize && form.maxTeamSize>1 ? "Solo and team entries register automatically." :
              "Solo registration. Set a maximum above 1 to allow teams."}
          </p>}
          {form.category==="competition" && form.teamFormationEnabled && (
            <div className="ml-6 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="field-label">Min Team Size</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={form.minTeamSize ?? ""}
                  onChange={(e) => setForm({ ...form, minTeamSize: e.target.value ? Number(e.target.value) : null })}
                  className="field-input"
                  placeholder="e.g. 2"
                />
              </div>
              <div>
                <label className="field-label">Max Team Size</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={form.maxTeamSize ?? ""}
                  onChange={(e) => setForm({ ...form, maxTeamSize: e.target.value ? Number(e.target.value) : null })}
                  className="field-input"
                  placeholder="e.g. 5"
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button disabled={logoUploading || posterUploading} className="btn-secondary">{editingId ? "Update Opportunity" : "Create Opportunity"}</button>
          {editingId && (
            <button type="button" className="btn-ghost" disabled={logoUploading || posterUploading} onClick={() => { showEditor(false); setEditingId(undefined); setForm(blankSection); setCoursesText(""); setDeadlineIst(""); setStartIst(""); }}>
              Cancel Edit
            </button>
          )}
        </div>
      </form>}

      <div className="ops-list">
        {!visibleItems.length && <p className="p-4 text-sm">No matching listings.</p>}
        {visibleItems.map((item) => (
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-brand-blue-soft px-2 py-1 text-xs font-bold uppercase text-brand-blue">{item.category}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.status === "published" ? "bg-emerald-50 text-emerald-700" : "bg-surface-border text-ink-500"}`}>
                  {item.status}
                </span>
                {item.featured && <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-red-ink"><Icon name="star" className="h-3 w-3" fill="currentColor" /> Featured</span>}
                {!isListingOpen(item) && item.status === "published" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-ink-600">
                    <Icon name="lock" className="h-3 w-3" /> Deadline passed · hidden publicly
                  </span>
                )}
              </div>
              <h3 className="mt-2 font-bold text-ink-900">{item.title}</h3>
              <p className="text-sm text-ink-500">{item.organization} · {item.location || "Remote"}</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost px-3 py-2 text-xs" disabled={logoUploading || posterUploading} onClick={() => startEdit(item)}><Icon name="pen" className="h-3.5 w-3.5" /> Edit</button>
              <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" onClick={() => remove(item.id)}><Icon name="trash" className="h-3.5 w-3.5" /> Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 2. REVIEW MANAGER (MODERATION)
function ReviewManager({ reviews, onUpdated }: { reviews: ReviewRecord[]; onUpdated: (msg: string) => void }) {
  async function updateStatus(id: string, status: "approved" | "rejected") {
    const result = await moderateReview(id, status);
    onUpdated(result.error || `Review marked as ${status}.`);
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this review?")) return;
    const result = await deleteReview(id);
    onUpdated(result.error || "Review deleted.");
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Moderation</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Student Reviews</h2>
        </div>
        <span className="text-sm text-ink-500">{reviews.length} total</span>
      </div>
      <p className="mt-2 text-sm text-ink-500">
        Approve, reject, or delete submitted reviews. Only approved reviews display publicly on college pages.
      </p>

      <div className="mt-6 space-y-3">
        {reviews.length ? (
          reviews.map((review) => (
            <article className="card p-5" key={review.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-ink-900">{review.name}</h3>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                      review.status === "approved" ? "bg-brand-blue-soft text-brand-blue" : review.status === "pending" ? "bg-brand-red-soft text-brand-red-ink" : "bg-surface-border text-ink-500"
                    }`}>
                      {review.status}
                    </span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-500">
                    <span>{review.collegeName || review.collegeId}</span>
                    <span aria-hidden="true">·</span>
                    <StarRating value={review.rating} className="text-brand-red-ink" starClassName="h-3 w-3" />
                    <span aria-hidden="true">·</span>
                    <span>{new Date(review.createdAt).toLocaleDateString()}</span>
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-ink-600">{review.review}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {review.status !== "approved" && (
                    <button className="btn-outline-blue px-3 py-1.5 text-xs" onClick={() => updateStatus(review.id, "approved")}>
                      Approve
                    </button>
                  )}
                  {review.status !== "rejected" && (
                    <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => updateStatus(review.id, "rejected")}>
                      Reject
                    </button>
                  )}
                  <button className="btn-ghost px-3 py-1.5 text-xs text-brand-red-ink" onClick={() => remove(review.id)}>
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="card border-dashed p-8 text-center text-sm text-ink-500">No reviews found.</div>
        )}
      </div>
    </div>
  );
}

// 3. MENTOR MANAGER
function MentorManager({
  mentors,
  colleges,
  onSaved,
}: {
  mentors: MentorRecord[];
  colleges: CollegeRecord[];
  onSaved: (msg: string) => void;
}) {
  const [form, setForm] = useState<Omit<MentorRecord, "id">>(blankMentor);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);

  function startEdit(item: MentorRecord) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      photoUrl: item.photoUrl,
      college: item.college || "",
      course: item.course || "",
      year: item.year || "",
      bio: item.bio || "",
      role: item.role || "Senior Mentor",
      expertise: item.expertise || "",
      profileUrl: item.profileUrl,
      contactUrl: item.contactUrl,
      active: item.active !== false,
      sortOrder: item.sortOrder ?? 0,
    });
  }

  async function handlePhotoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const result = await uploadMentorPhoto(file);
    setUploading(false);
    if (result.data) {
      setForm((prev) => ({ ...prev, photoUrl: result.data }));
      onSaved("Photo uploaded successfully.");
    } else {
      onSaved(result.error || "Failed to upload photo.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = await saveMentor(form, editingId);
    if (result.error) {
      onSaved(result.error);
    } else {
      onSaved(editingId ? "Mentor updated successfully." : "Mentor added successfully.");
      setForm(blankMentor);
      setEditingId(undefined);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this mentor?")) return;
    const result = await deleteMentor(id);
    onSaved(result.error || "Mentor deleted.");
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Community</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Mentors & Seniors</h2>
        </div>
        <span className="text-sm text-ink-500">{mentors.length} total</span>
      </div>

      <form onSubmit={submit} className="card mt-6 p-5 sm:p-6">
        <h3 className="text-lg font-bold text-ink-900">{editingId ? "Edit Mentor" : "Add New Mentor"}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Full Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="field-input" placeholder="e.g. A. Khanna" />
          </div>
          <div>
            <label className="field-label">Affiliated College</label>
            <select
              value={form.college || ""}
              onChange={(e) => setForm({ ...form, college: e.target.value })}
              className="field-input"
            >
              <option value="">General / Not college specific</option>
              {colleges.map((c) => (
                <option value={c.name} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Course</label>
            <input value={form.course || ""} onChange={(e) => setForm({ ...form, course: e.target.value })} className="field-input" placeholder="e.g. BSc (Hons) Physics" />
          </div>
          <div>
            <label className="field-label">Year / Status</label>
            <input value={form.year || ""} onChange={(e) => setForm({ ...form, year: e.target.value })} className="field-input" placeholder="e.g. 3rd Year or Alum" />
          </div>
          <div>
            <label className="field-label">Designation / Role</label>
            <input value={form.role || ""} onChange={(e) => setForm({ ...form, role: e.target.value })} className="field-input" placeholder="e.g. Senior Mentor" />
          </div>
          <div>
            <label className="field-label">Expertise / Guidance Areas</label>
            <input value={form.expertise || ""} onChange={(e) => setForm({ ...form, expertise: e.target.value })} className="field-input" placeholder="e.g. CUET prep, Research & Physics labs" />
          </div>
          <div>
            <label className="field-label">Photo (Upload image)</label>
            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="field-input text-xs" />
            {uploading && <p className="mt-1 text-xs text-brand-blue font-semibold">Uploading photo…</p>}
            {form.photoUrl && <p className="mt-1 text-xs text-ink-500 truncate">Current photo: {form.photoUrl}</p>}
          </div>
          <div>
            <label className="field-label">Contact / Profile URL</label>
            <input type="url" value={form.contactUrl || ""} onChange={(e) => setForm({ ...form, contactUrl: e.target.value })} className="field-input" placeholder="https://linkedin.com/in/... or mailto:..." />
          </div>
          <div>
            <label className="field-label">Sort Order</label>
            <input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} className="field-input" />
          </div>
          <div className="flex items-center pt-6">
            <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active (Visible on public pages)
            </label>
          </div>
        </div>
        <label className="field-label mt-4">Bio / Background</label>
        <textarea value={form.bio || ""} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="field-input min-h-20" placeholder="Brief factual mentor summary..." />
        <div className="mt-5 flex gap-2">
          <button className="btn-secondary">{editingId ? "Update Mentor" : "Add Mentor"}</button>
          {editingId && (
            <button type="button" className="btn-ghost" onClick={() => { setEditingId(undefined); setForm(blankMentor); }}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="mt-8 space-y-3">
        {mentors.map((item) => (
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
            <div className="flex items-center gap-4">
              {item.photoUrl ? (
                <img src={item.photoUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue font-bold">
                  {item.name.slice(0, 1)}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-ink-900">{item.name}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.active ? "bg-brand-blue-soft text-brand-blue" : "bg-surface-border text-ink-500"}`}>
                    {item.active ? "Active" : "Inactive"}
                  </span>
                  <span className="text-xs text-ink-500">Order: {item.sortOrder}</span>
                </div>
                <p className="text-xs text-ink-500">{[item.role, item.college, item.course, item.year].filter(Boolean).join(" · ")}</p>
                {item.expertise && <p className="mt-1 text-xs text-brand-blue font-semibold">{item.expertise}</p>}
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost px-3 py-2 text-xs" onClick={() => startEdit(item)}><Icon name="pen" className="h-3.5 w-3.5" /> Edit</button>
              <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" onClick={() => remove(item.id)}><Icon name="trash" className="h-3.5 w-3.5" /> Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 4. VIDEO MANAGER
function VideoManager({
  videos,
  colleges,
  onSaved,
}: {
  videos: VideoRecord[];
  colleges: CollegeRecord[];
  onSaved: (msg: string) => void;
}) {
  const [form, setForm] = useState<Omit<VideoRecord, "id">>(blankVideo);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [urlError, setUrlError] = useState<string | null>(null);

  function startEdit(item: VideoRecord) {
    setEditingId(item.id);
    setUrlError(null);
    setForm({
      title: item.title,
      youtubeUrl: item.youtubeUrl || "",
      thumbnail: item.thumbnail,
      category: item.category,
      collegeId: item.collegeId,
      college: item.college,
      description: item.description || "",
      duration: item.duration || "",
      featured: Boolean(item.featured),
      active: item.active !== false,
      sortOrder: item.sortOrder ?? 0,
      publishedAt: item.publishedAt || null,
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setUrlError(null);
    if (form.youtubeUrl) {
      const safe = sanitizeYouTubeUrl(form.youtubeUrl);
      if (!safe) {
        setUrlError("Please enter a valid YouTube URL (e.g. https://www.youtube.com/watch?v=... or https://youtu.be/...)");
        return;
      }
    }
    // Auto-extract thumbnail if left blank
    const finalThumbnail = form.thumbnail || getYouTubeThumbnailUrl(form.youtubeUrl);
    const payload = {
      ...form,
      thumbnail: finalThumbnail,
    };
    const result = await saveVideo(payload, editingId);
    if (result.error) {
      onSaved(result.error);
    } else {
      onSaved(editingId ? "Video updated successfully." : "Video added successfully.");
      setForm(blankVideo);
      setEditingId(undefined);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this video?")) return;
    const result = await deleteVideo(id);
    onSaved(result.error || "Video deleted.");
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Media</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">College Videos</h2>
        </div>
        <span className="text-sm text-ink-500">{videos.length} total</span>
      </div>

      <form onSubmit={submit} className="card mt-6 p-5 sm:p-6">
        <h3 className="text-lg font-bold text-ink-900">{editingId ? "Edit Video" : "Add New Video"}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Title</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="field-input" placeholder="e.g. North Campus Walkthrough & Tour" />
          </div>
          <div>
            <label className="field-label">Category</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="field-input">
              <option value="college_review">College Review</option>
              <option value="campus_tour">Campus Tour</option>
              <option value="student_interview">Student Interview</option>
              <option value="podcast">Podcast</option>
              <option value="cuet_guidance">CUET Guidance</option>
              <option value="campus_story">Campus Story</option>
            </select>
          </div>
          <div>
            <label className="field-label">YouTube URL</label>
            <input
              type="url"
              required
              value={form.youtubeUrl || ""}
              onChange={(e) => {
                setForm({ ...form, youtubeUrl: e.target.value });
                setUrlError(null);
              }}
              className="field-input"
              placeholder="https://www.youtube.com/watch?v=..."
            />
            {urlError && <p className="mt-1 text-xs font-semibold text-brand-red-ink">{urlError}</p>}
          </div>
          <div>
            <label className="field-label">Custom Thumbnail URL (Optional)</label>
            <input
              type="url"
              value={form.thumbnail || ""}
              onChange={(e) => setForm({ ...form, thumbnail: e.target.value })}
              className="field-input"
              placeholder="Leave blank to auto-generate from YouTube"
            />
          </div>
          <div>
            <label className="field-label">Associated College (Optional)</label>
            <select
              value={form.collegeId || ""}
              onChange={(e) => {
                const selected = colleges.find((c) => c.id === e.target.value);
                setForm({ ...form, collegeId: e.target.value || null, college: selected ? selected.name : null });
              }}
              className="field-input"
            >
              <option value="">None / General campus media</option>
              {colleges.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Duration</label>
            <input value={form.duration || ""} onChange={(e) => setForm({ ...form, duration: e.target.value })} className="field-input" placeholder="e.g. 12:40" />
          </div>
          <div>
            <label className="field-label">Sort Order</label>
            <input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} className="field-input" />
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-6">
            <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
              <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} />
              Featured Video
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-ink-700">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active (Visible publicly)
            </label>
          </div>
        </div>
        <label className="field-label mt-4">Description / Summary</label>
        <textarea value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} className="field-input min-h-20" placeholder="Brief description of video contents..." />
        <div className="mt-5 flex gap-2">
          <button className="btn-secondary">{editingId ? "Update Video" : "Add Video"}</button>
          {editingId && (
            <button type="button" className="btn-ghost" onClick={() => { setEditingId(undefined); setForm(blankVideo); }}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="mt-8 space-y-3">
        {videos.map((item) => (
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-brand-blue-soft px-2 py-1 text-xs font-bold uppercase text-brand-blue">
                  {item.category.replace(/_/g, " ")}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.active ? "bg-brand-blue-soft text-brand-blue" : "bg-surface-border text-ink-500"}`}>
                  {item.active ? "Active" : "Inactive"}
                </span>
                {item.featured && <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-red-ink"><Icon name="star" className="h-3 w-3" fill="currentColor" /> Featured</span>}
                {item.college && <span className="text-xs font-semibold text-ink-600">College: {item.college}</span>}
              </div>
              <h3 className="mt-2 font-bold text-ink-900">{item.title}</h3>
              {item.duration && <p className="text-xs text-ink-500">Duration: {item.duration} · Sort Order: {item.sortOrder}</p>}
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost px-3 py-2 text-xs" onClick={() => startEdit(item)}><Icon name="pen" className="h-3.5 w-3.5" /> Edit</button>
              <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" onClick={() => remove(item.id)}><Icon name="trash" className="h-3.5 w-3.5" /> Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 5. TEAM ROLE MANAGER
function TeamRoleManager({ roles, onSaved }: { roles: TeamRoleRecord[]; onSaved: (msg: string) => void }) {
  const [form, setForm] = useState<Omit<TeamRoleRecord, "id">>(blankRole);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [respText, setRespText] = useState("");
  const [reqText, setReqText] = useState("");
  const [benText, setBenText] = useState("");

  function startEdit(item: TeamRoleRecord) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      slug: item.slug,
      shortDescription: item.shortDescription,
      fullDescription: item.fullDescription,
      responsibilities: item.responsibilities,
      requirements: item.requirements,
      benefits: item.benefits,
      workMode: item.workMode,
      duration: item.duration,
      googleFormUrl: item.googleFormUrl,
      isOpen: item.isOpen,
    });
    setRespText(item.responsibilities.join("\n"));
    setReqText(item.requirements.join("\n"));
    setBenText(item.benefits.join("\n"));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const payload: Omit<TeamRoleRecord, "id"> = {
      ...form,
      responsibilities: respText.split("\n").map((s) => s.trim()).filter(Boolean),
      requirements: reqText.split("\n").map((s) => s.trim()).filter(Boolean),
      benefits: benText.split("\n").map((s) => s.trim()).filter(Boolean),
    };
    const result = await saveTeamRole(payload, editingId);
    if (result.error) {
      onSaved(result.error);
    } else {
      onSaved(editingId ? "Role updated successfully." : "Role added successfully.");
      setForm(blankRole);
      setRespText("");
      setReqText("");
      setBenText("");
      setEditingId(undefined);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this role?")) return;
    const result = await deleteTeamRole(id);
    onSaved(result.error || "Role deleted.");
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Hiring</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Team Positions</h2>
        </div>
        <span className="text-sm text-ink-500">{roles.length} total</span>
      </div>

      <form onSubmit={submit} className="card mt-6 p-5 sm:p-6">
        <h3 className="text-lg font-bold text-ink-900">{editingId ? "Edit Position" : "Add Position"}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Role Title</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="field-input" placeholder="e.g. Campus Correspondent" />
          </div>
          <div>
            <label className="field-label">Slug</label>
            <input required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className="field-input" placeholder="e.g. campus-correspondent" />
          </div>
          <div>
            <label className="field-label">Work Mode</label>
            <input value={form.workMode || ""} onChange={(e) => setForm({ ...form, workMode: e.target.value })} className="field-input" placeholder="e.g. Remote · Part-time" />
          </div>
          <div>
            <label className="field-label">Duration</label>
            <input value={form.duration || ""} onChange={(e) => setForm({ ...form, duration: e.target.value })} className="field-input" placeholder="e.g. 3 Months" />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label">Google Form Application URL</label>
            <input type="url" value={form.googleFormUrl || ""} onChange={(e) => setForm({ ...form, googleFormUrl: e.target.value })} className="field-input" placeholder="https://forms.google.com/..." />
          </div>
        </div>

        <label className="field-label mt-4">Short Description</label>
        <input required value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className="field-input" />

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="field-label">Responsibilities (1 per line)</label>
            <textarea value={respText} onChange={(e) => setRespText(e.target.value)} className="field-input min-h-24" />
          </div>
          <div>
            <label className="field-label">Requirements (1 per line)</label>
            <textarea value={reqText} onChange={(e) => setReqText(e.target.value)} className="field-input min-h-24" />
          </div>
          <div>
            <label className="field-label">Benefits (1 per line)</label>
            <textarea value={benText} onChange={(e) => setBenText(e.target.value)} className="field-input min-h-24" />
          </div>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-ink-700">
          <input type="checkbox" checked={form.isOpen} onChange={(e) => setForm({ ...form, isOpen: e.target.checked })} />
          Open for Applications
        </label>

        <div className="mt-5 flex gap-2">
          <button className="btn-secondary">{editingId ? "Update Position" : "Add Position"}</button>
          {editingId && (
            <button type="button" className="btn-ghost" onClick={() => { setEditingId(undefined); setForm(blankRole); }}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="mt-8 space-y-3">
        {roles.map((item) => (
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
            <div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.isOpen ? "bg-brand-red-soft text-brand-red-ink" : "bg-surface-border text-ink-500"}`}>
                  {item.isOpen ? "Open" : "Closed"}
                </span>
                <h3 className="font-bold text-ink-900">{item.title}</h3>
              </div>
              <p className="mt-1 text-sm text-ink-500">{item.shortDescription}</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost px-3 py-2 text-xs" onClick={() => startEdit(item)}><Icon name="pen" className="h-3.5 w-3.5" /> Edit</button>
              <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" onClick={() => remove(item.id)}><Icon name="trash" className="h-3.5 w-3.5" /> Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 6. TEAM MEMBER MANAGER
function TeamMemberManager({ members, onSaved }: { members: TeamMemberRecord[]; onSaved: (msg: string) => void }) {
  const [form, setForm] = useState<Omit<TeamMemberRecord, "id">>(blankMember);
  const [editingId, setEditingId] = useState<string | undefined>();

  function startEdit(item: TeamMemberRecord) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      photoUrl: item.photoUrl,
      role: item.role || "",
      college: item.college || "",
      course: item.course || "",
      shortBio: item.shortBio || "",
      linkedinUrl: item.linkedinUrl,
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = await saveTeamMember(form, editingId);
    if (result.error) {
      onSaved(result.error);
    } else {
      onSaved(editingId ? "Team member updated successfully." : "Team member added successfully.");
      setForm(blankMember);
      setEditingId(undefined);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this team member?")) return;
    const result = await deleteTeamMember(id);
    onSaved(result.error || "Team member deleted.");
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Team</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Contributors & Team</h2>
        </div>
        <span className="text-sm text-ink-500">{members.length} total</span>
      </div>

      <form onSubmit={submit} className="card mt-6 p-5 sm:p-6">
        <h3 className="text-lg font-bold text-ink-900">{editingId ? "Edit Contributor" : "Add Contributor"}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="field-input" placeholder="e.g. Student Lead" />
          </div>
          <div>
            <label className="field-label">Role</label>
            <input value={form.role || ""} onChange={(e) => setForm({ ...form, role: e.target.value })} className="field-input" placeholder="e.g. Content Writer" />
          </div>
          <div>
            <label className="field-label">College</label>
            <input value={form.college || ""} onChange={(e) => setForm({ ...form, college: e.target.value })} className="field-input" placeholder="e.g. Hans Raj College" />
          </div>
          <div>
            <label className="field-label">Course</label>
            <input value={form.course || ""} onChange={(e) => setForm({ ...form, course: e.target.value })} className="field-input" placeholder="e.g. BSc Physics" />
          </div>
        </div>
        <label className="field-label mt-4">Short Bio</label>
        <textarea value={form.shortBio || ""} onChange={(e) => setForm({ ...form, shortBio: e.target.value })} className="field-input min-h-20" placeholder="Short bio..." />
        <div className="mt-5 flex gap-2">
          <button className="btn-secondary">{editingId ? "Update Member" : "Add Member"}</button>
          {editingId && (
            <button type="button" className="btn-ghost" onClick={() => { setEditingId(undefined); setForm(blankMember); }}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="mt-8 space-y-3">
        {members.map((item) => (
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
            <div>
              <h3 className="font-bold text-ink-900">{item.name}</h3>
              <p className="text-sm text-ink-500">{item.role}{item.college ? ` · ${item.college}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost px-3 py-2 text-xs" onClick={() => startEdit(item)}><Icon name="pen" className="h-3.5 w-3.5" /> Edit</button>
              <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" onClick={() => remove(item.id)}><Icon name="trash" className="h-3.5 w-3.5" /> Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// COLLEGE IMAGE MANAGER
function HomepageAnimationManager({
  items,
  onSaved,
}: {
  items: HomepageAnimationRecord[];
  onSaved: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const active = items.find((item) => item.enabled) || null;
  const retired = items.filter((item) => !item.enabled);

  async function upload(file: File) {
    setBusy(true);
    const result = await uploadHomepageAnimation(file);
    setBusy(false);
    if (result.error) {
      onSaved(result.error);
      return;
    }
    onSaved(`Uploaded "${result.data?.title}". Choose Make live to put it in the header.`);
  }

  async function makeLive(item: HomepageAnimationRecord) {
    setBusy(true);
    const result = await setActiveHomepageAnimation(item.id);
    setBusy(false);
    onSaved(result.error || `“${item.title}” is now live in the header.`);
  }

  async function takeOffline(item: HomepageAnimationRecord) {
    setBusy(true);
    const result = await setHomepageAnimationEnabled(item.id, false);
    setBusy(false);
    onSaved(result.error || `“${item.title}” is offline. The header shows nothing until you enable another.`);
  }

  async function remove(item: HomepageAnimationRecord) {
    if (!window.confirm(`Delete "${item.title}"? The file is removed from storage too.`)) return;
    setBusy(true);
    const result = await deleteHomepageAnimation(item.id);
    setBusy(false);
    onSaved(result.error || `Deleted "${item.title}".`);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Homepage Media</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Homepage Animation</h2>
        </div>
        <span className="text-sm text-ink-500">{items.length} uploaded</span>
      </div>
      <p className="mt-2 text-sm text-ink-500">
        A small branded animation in front of the college search on the homepage header. One at a time;
        visitors only ever see the one you leave enabled. GIF, WebP, PNG or JPEG.
      </p>

      <div className="mt-6 card p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Currently live</p>
        {active ? (
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <img
                src={active.fileUrl}
                alt={active.title}
                className="h-16 w-24 shrink-0 rounded-lg border border-surface-border bg-surface-soft object-contain"
              />
              <div className="min-w-0">
                <p className="truncate font-bold text-sm text-ink-900">{active.title}</p>
                <p className="mt-0.5 truncate font-mono text-xs text-ink-500">{active.filePath.split("/").pop()}</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Live on the homepage
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <label className={`btn-ghost px-3 py-2 text-xs cursor-pointer ${busy ? "opacity-60 pointer-events-none" : ""}`}>
                Replace
                <input
                  type="file"
                  accept="image/gif,image/webp,image/png,image/jpeg"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) upload(file);
                  }}
                />
              </label>
              <button className="btn-ghost px-3 py-2 text-xs" disabled={busy} onClick={() => takeOffline(active)}>
                Disable
              </button>
              <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" disabled={busy} onClick={() => remove(active)}>
                Delete
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-500">
              Nothing is live. The header slot hides itself, so the search bar stays where it is.
            </p>
            <label className={`btn-primary px-3 py-2 text-xs cursor-pointer shrink-0 ${busy ? "opacity-60 pointer-events-none" : ""}`}>
              {busy ? "Uploading…" : "Upload GIF"}
              <input
                type="file"
                accept="image/gif,image/webp,image/png,image/jpeg"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) upload(file);
                }}
              />
            </label>
          </div>
        )}
      </div>

      {retired.length > 0 && (
        <div className="mt-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Other uploads</p>
          {retired.map((item) => (
            <div key={item.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={item.fileUrl}
                  alt=""
                  aria-hidden="true"
                  className="h-12 w-20 shrink-0 rounded-lg border border-surface-border bg-surface-soft object-contain"
                />
                <div className="min-w-0">
                  <p className="truncate font-bold text-sm text-ink-900">{item.title}</p>
                  <p className="mt-0.5 truncate font-mono text-xs text-ink-500">{item.filePath.split("/").pop()}</p>
                  <p className="text-xs text-ink-500">Offline · updated {new Date(item.updatedAt).toLocaleDateString()}</p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="btn-ghost px-3 py-2 text-xs" disabled={busy} onClick={() => makeLive(item)}>
                  Make live
                </button>
                <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" disabled={busy} onClick={() => remove(item)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CollegeImageManager({ colleges, onSaved }: { colleges: CollegeRecord[]; onSaved: (msg: string) => void }) {
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [localImages, setLocalImages] = useState<Record<string, string>>({});

  async function handleImageUpload(college: CollegeRecord, event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingId(college.id);
    const uploadResult = await uploadCollegeImage(college.id, file);
    if (!uploadResult.data) {
      onSaved(uploadResult.error || "Failed to upload image.");
      setUploadingId(null);
      event.target.value = "";
      return;
    }
    const saveResult = await saveCollegeImage(college.id, uploadResult.data);
    setUploadingId(null);
    event.target.value = "";
    if (saveResult.error) {
      onSaved(saveResult.error);
    } else {
      setLocalImages((prev) => ({ ...prev, [college.id]: uploadResult.data! }));
      onSaved(`Image updated for ${college.name}.`);
    }
  }

  async function handleRemoveImage(college: CollegeRecord) {
    if (!window.confirm(`Remove the hero image for ${college.name}?`)) return;
    const result = await saveCollegeImage(college.id, null);
    if (result.error) {
      onSaved(result.error);
    } else {
      setLocalImages((prev) => { const next = { ...prev }; delete next[college.id]; return next; });
      onSaved(`Image removed for ${college.name}.`);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">College Media</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">College Images</h2>
        </div>
        <span className="text-sm text-ink-500">{colleges.length} colleges</span>
      </div>
      <p className="mt-2 text-sm text-ink-500">Upload hero images for each college. Images appear on college directory cards and individual college pages.</p>

      <div className="mt-6 space-y-3">
        {colleges.map((college) => {
          const currentImage = localImages[college.id] ?? college.heroImageUrl;
          const isUploading = uploadingId === college.id;
          return (
            <div key={college.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                {currentImage ? (
                  <img src={currentImage} alt={college.name} className="w-16 h-12 object-cover rounded-lg border border-surface-border shrink-0" />
                ) : (
                  <div className="w-16 h-12 rounded-lg border-2 border-dashed border-surface-border bg-surface-soft flex items-center justify-center text-[11px] text-ink-500 shrink-0">
                    No image
                  </div>
                )}
                <div>
                  <h3 className="font-bold text-sm text-ink-900">{college.name}</h3>
                  <p className="text-xs text-ink-500">{college.campus}{college.location ? ` · ${college.location}` : ""}</p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <label className={`btn-ghost px-3 py-2 text-xs cursor-pointer ${isUploading ? "opacity-60 pointer-events-none" : ""}`}>
                  {isUploading ? "Uploading…" : currentImage ? "Replace" : "Upload"}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => handleImageUpload(college, e)} disabled={isUploading} />
                </label>
                {currentImage && (
                  <button className="btn-ghost px-3 py-2 text-xs text-brand-red-ink" onClick={() => handleRemoveImage(college)} disabled={isUploading}>
                    Remove
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}