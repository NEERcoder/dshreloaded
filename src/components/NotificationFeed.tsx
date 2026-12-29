import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "../components/Icon";
import { announceNotificationsChanged, NOTIFICATIONS_CHANGED } from "../components/NotificationBell";
import { StudentAvatar } from "../components/circle/StudentCard";
import { sanitizeExternalUrl } from "../lib/urlSafety";
import type { ActivityGroup } from "../lib/notifications";
import { Link } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import { acceptConnectionRequest, rejectConnectionRequest, getMyNotifications, type NotificationRecord } from "../lib/dataAccess";

const icons: Record<ActivityGroup, string> = {
  Events:"calendar", Messages:"message", Circle: "users", Teams: "handshake", Competitions: "trophy", Internships: "briefcase", Assessments: "checklist",
};
const dayFormat = new Intl.DateTimeFormat("en-IN", {day:"numeric", month:"long", year:"numeric"});
const clock = new Intl.DateTimeFormat("en-IN", {hour:"numeric", minute:"2-digit"});
function dayOf(stamp: string) {
  const date = new Date(stamp);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Today";
  today.setDate(today.getDate()-1);
  return date.toDateString() === today.toDateString() ? "Yesterday" : dayFormat.format(date);
}

function Inbox() {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState("");
  const feed = useRef<HTMLDivElement>(null);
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
      feed.current?.focus({preventScroll:true});
    } catch {
      setActionError("Couldn’t verify the latest status. Check your connections before trying again.");
    } finally {
      setBusy("");
      announceNotificationsChanged();
    }
  }

  const visible=items.slice(0,limit);
  const hasMore=items.length>limit;
  return <>
    {error && <p role="alert">{error} <button onClick={refresh}>Try again</button></p>}
    {feedback && <p className="inbox-feedback" role="status">{feedback}</p>}
    {actionError && <p role="alert">{actionError} <button onClick={() => {setActionError(""); refresh();}}>Refresh</button></p>}
    {loading && !items.length ? <p className="inbox-empty" role="status">Loading notifications…</p>
    : !visible.length ? !error && <p className="inbox-empty" role="status">No notifications yet. Requests and application updates will appear here.</p> : (
      <div ref={feed} tabIndex={-1} className="inbox-feed" aria-busy={loading}>
        {visible.map((item, i) => {
          const day = dayOf(item.createdAt);
          return <div key={item.id}>
            {(!i || day !== dayOf(visible[i-1].createdAt)) && <h2>{day}</h2>}
            <article>
              {item.actor ? <Link className="inbox-photo" href={"/circle/"+item.actor.userId} aria-label={"View "+item.actor.fullName}>
                <StudentAvatar name={item.actor.fullName} src={sanitizeExternalUrl(item.actor.avatarUrl) ?? null} className="inbox-face"/>
              </Link> : <span className="inbox-symbol" data-group={item.group} aria-hidden="true">
                <Icon name={icons[item.group]}/>
              </span>}
              <div className="inbox-copy">
                <div className="inbox-meta">
                  <time dateTime={item.createdAt}>{clock.format(new Date(item.createdAt))}</time>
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
                </div> : <Link className="inbox-destination" href={item.href}>
                  {item.request === "accepted" ? "Connected" : item.action} <Icon name="arrow"/>
                </Link>}
              </div>
            </article>
          </div>;
        })}
      </div>
    )}
    {hasMore && <button className="inbox-more" disabled={loading}
      onClick={() => setLimit(n => n+50)}>{loading ? "Loading…" : "Load older updates"}</button>}
  </>;
}

export default function NotificationFeed() {
  const {user,loading} = useAuth();
  if (loading) return <p className="inbox-empty" role="status">Loading notifications…</p>;
  if (user) return <Inbox key={user.id}/>;
  return <div className="inbox-empty">
    <p>Sign in to see team invites, application updates, live rounds and results.</p>
    <Link href="/login?next=%2Fnotifications" className="btn-primary">Sign in <Icon name="arrow"/></Link>
  </div>;
}
