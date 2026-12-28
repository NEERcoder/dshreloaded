import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import SoundSwitch from "../components/SoundSwitch";
import { announceNotificationsChanged, NOTIFICATIONS_CHANGED, useUnreadNotificationCount } from "../components/NotificationBell";
import { StudentAvatar } from "../components/circle/StudentCard";
import { sanitizeExternalUrl } from "../lib/urlSafety";
import { filterActivity, type ActivityGroup } from "../lib/notifications";
import { Link } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import {
  acceptConnectionRequest, rejectConnectionRequest, getMyNotifications, markAllNotificationsRead, markNotificationRead, type NotificationRecord,
} from "../lib/dataAccess";
import "./notifications.css";

const AssessmentUpdates = lazy(() => import("../assessments/Links"));
const icons: Record<ActivityGroup, string> = {
  Circle: "users", Teams: "handshake", Competitions: "trophy", Internships: "briefcase", Assessments: "checklist",
};
const groups = ["All", "Unread", ...Object.keys(icons)];
const dayFormat = new Intl.DateTimeFormat("en-IN", {day:"numeric", month:"long", year:"numeric"});
const clock = new Intl.DateTimeFormat("en-IN", {hour:"numeric", minute:"2-digit"});
function dayOf(stamp: string) {
  const date = new Date(stamp);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Today";
  today.setDate(today.getDate()-1);
  return date.toDateString() === today.toDateString() ? "Yesterday" : dayFormat.format(date);
}

function BellArt() {
  return <svg aria-hidden="true" className="inbox-art" viewBox="0 0 96 76" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 44h9m-3-16 8 4m54 5 9-3m-7 15h8" stroke="#84a9ee"/>
    <g transform="rotate(-12 48 38)" stroke="#1057cd">
      <path d="M43 62c1 9 12 9 13 0M46 13v-2c0-6 7-6 7 0v2"/>
      <path d="M26 57c-3 0-4-3-2-6 6-6 6-12 6-19a19 19 0 0 1 38 0c0 7 0 13 6 19 2 3 1 6-2 6Z" fill="#e0ecff"/>
      <path d="M39 31q0-7 8-10" stroke="white" strokeWidth="5"/>
    </g>
    <circle cx="65" cy="17" r="10" fill="#ff812e" stroke="white"/>
  </svg>;
}

function Inbox() {
  const unread = useUnreadNotificationCount();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState("");
  const filters = useRef<HTMLElement>(null);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && document.activeElement === document.body) {
      filters.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    }
    wasBusy.current = !!busy;
  }, [busy]);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const [reload, setReload] = useState(0);
  const refresh = useCallback(() => setReload(n => n+1), []);
  useEffect(() => {
    let timer: number;
    const sync = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 220);
    };
    window.addEventListener(NOTIFICATIONS_CHANGED, sync);
    return () => { window.clearTimeout(timer); window.removeEventListener(NOTIFICATIONS_CHANGED, sync); };
  }, [refresh]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    getMyNotifications(limit + 1).then(result => {
      if (!current) return;
      if (!result.error) setItems(result.data);
      setError(result.error ? "Couldn’t refresh notifications." : "");
      setLoading(false);
    }).catch(() => {
      if (current) {
        setLoading(false);
        setError("Couldn’t load notifications. Check your connection.");
      }
    });
    return () => { current = false; };
  }, [limit, reload]);

  async function mark(id?: string) {
    if (busy) return;
    setBusy(id || "all");
    setActionError("");
    setFeedback("");
    try {
      const result = await (id ? markNotificationRead(id) : markAllNotificationsRead());
      if (result.error) setActionError(result.error);
      else {
        setItems(rows => rows.map(row => !id || row.id === id ? {...row, read:true} : row));
        setFeedback(id ? "Notification marked as read." : "All notifications marked as read.");
      }
    } catch {
      setActionError("Couldn’t confirm the change. Refresh notifications before trying again.");
    } finally {
      setBusy("");
      announceNotificationsChanged();
    }
  }

  async function respond(item: NotificationRecord, approve: boolean) {
    if (!item.connectionId || busy || item.request !== "pending") return;
    setBusy(item.id);
    setActionError("");
    setFeedback("");
    try {
      const reply = approve ? acceptConnectionRequest : rejectConnectionRequest;
      const result = await reply(item.connectionId);
      if (result.error) {
        setActionError(result.error);
        return;
      }
      // Reject removes the request and its linked notification in the same transaction.
      setItems(rows => approve
        ? rows.map(row => row.id === item.id ? {...row, request:"accepted", read:true} : row)
        : rows.filter(row => row.id !== item.id));
      setFeedback(approve ? "Connection approved." : "Request rejected.");
      if (approve && !item.read) await markNotificationRead(item.id);
    } catch {
      setActionError("Couldn’t verify the latest status. Check your connections before trying again.");
    } finally {
      setBusy("");
      announceNotificationsChanged();
    }
  }

  const visible = filterActivity(items.slice(0,limit), filter, query);
  const filtered = filter !== "All" || !!query;
  const hasMore = items.length > limit;
  return <>
    <div className="inbox-top">
      <h1>Notifications</h1>
      <SoundSwitch />
    </div>
    <div className="inbox-actions">
      <label>
        <Icon name="search"/>
        <input type="search" value={query} placeholder="Search updates" aria-label="Search notifications"
          onChange={e => setQuery(e.target.value)} />
      </label>
      <button className="inbox-mark" disabled={!!busy || !unread} onClick={() => mark()}>
        <Icon name="check"/> {busy === "all" ? "Marking…" : "Mark all read"}
      </button>
    </div>
    <nav ref={filters} className="inbox-filters" aria-label="Filter notifications" data-swipe-ignore>
      {groups.map(group => <button key={group} type="button" aria-pressed={filter===group}
        onClick={e => {setFilter(group); e.currentTarget.scrollIntoView({block:"nearest", inline:"nearest"});}}>
        {group}{group==="Unread" && <b aria-live="polite">{unread}</b>}
      </button>)}
    </nav>
    {error && <p role="alert">{error} <button onClick={refresh}>Try again</button></p>}
    {feedback && <div className="inbox-feedback" role="status">{feedback}
      <button onClick={()=>{
        setFeedback("");
        filters.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
      }} aria-label="Dismiss status"><Icon name="close"/></button>
    </div>}
    {actionError && <p role="alert">{actionError} <button onClick={() => {setActionError(""); refresh();}}>Refresh notifications</button></p>}
    {loading && !items.length ? <p className="inbox-empty" role="status">Loading notifications…</p>
    : !visible.length && !error ? (
      <div className="inbox-empty" role="status">
        <BellArt />
        <h2>{hasMore ? "No matches in recent updates" : query ? "No matches" : filter==="Unread" ? "You’re all caught up" : filter==="All" ? "No notifications yet" : "No updates in this section"}</h2>
        {filtered ? <button onClick={() => {setQuery("");setFilter("All");}}>Show all updates</button>
          : <p>Requests, application updates and round results will appear here.</p>}
      </div>
    ) : (
      <div className="inbox-feed" aria-busy={loading}>
        {visible.map((item, i) => {
          const day = dayOf(item.createdAt);
          return <div key={item.id}>
            {(!i || day !== dayOf(visible[i-1].createdAt)) && <h2>{day}</h2>}
            <article className={item.read ? "" : "is-new"}>
              {item.actor ? <Link className="inbox-photo" href={"/circle/"+item.actor.userId} aria-label={"View "+item.actor.fullName}>
                <StudentAvatar name={item.actor.fullName} src={sanitizeExternalUrl(item.actor.avatarUrl) ?? null} className="inbox-face"/>
              </Link> : <span className="inbox-symbol" data-group={item.group} aria-hidden="true">
                <Icon name={icons[item.group]}/>
              </span>}
              <div className="inbox-copy">
                <div className="inbox-meta">
                  <span>{item.group}</span>
                  <time dateTime={item.createdAt}>{clock.format(new Date(item.createdAt))}</time>
                  {!item.read && <b>New</b>}
                </div>
                <h3>{item.title}</h3>
                {item.detail && <p>{item.actor ? <>
                  <Link href={"/circle/"+item.actor.userId}>{item.actor.fullName}</Link>
                  {item.detail.slice(item.actor.fullName.length)}
                </> : item.detail}</p>}
                {item.request === "pending" ? <div className="inbox-reply" aria-busy={busy===item.id}>
                  <button disabled={!!busy} onClick={()=>respond(item,true)} aria-label={"Approve request from "+item.detail}>
                    <Icon name="check"/> Approve
                  </button>
                  <button disabled={!!busy} onClick={()=>respond(item,false)} aria-label={"Reject request from "+item.detail}>Reject</button>
                </div> : <Link className="inbox-destination" href={item.href}
                  onClick={() => {if (!item.read) void mark(item.id);}}>
                  {item.request === "accepted" ? "Connected" : item.action} <Icon name="arrow"/>
                </Link>}
              </div>
              {!item.read && <button className="inbox-check" disabled={!!busy}
                aria-label={"Mark as read, "+item.title} title="Mark as read" onClick={() => mark(item.id)}>
                <Icon name={busy===item.id ? "loader" : "check"}/>
              </button>}
            </article>
          </div>;
        })}
      </div>
    )}
    {hasMore && <button className="inbox-more" disabled={loading}
      onClick={() => setLimit(n => n+50)}>{loading ? "Loading…" : "Load older updates"}</button>}
    {!filtered && <Suspense fallback={null}><AssessmentUpdates /></Suspense>}
  </>;
}

export default function NotificationsPage() {
  const {user,loading} = useAuth();
  return <PageShell title="Notifications | JAVLIN" description="Your connections, teams, applications, competition rounds and assessments.">
    <section className="inbox" aria-label="Notifications">
      {loading ? <p className="inbox-empty" role="status">Loading notifications…</p>
        : user ? <Inbox key={user.id}/> : <div className="inbox-empty">
          <BellArt />
          <h1>Notifications</h1>
          <p>Sign in to see team invites, application updates, live rounds and results.</p>
          <Link href="/login?next=%2Fnotifications" className="btn-primary">Sign in <Icon name="arrow"/></Link>
        </div>}
    </section>
  </PageShell>;
}
