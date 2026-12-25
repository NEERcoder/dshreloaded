import {lazy as loadAssessment,Suspense as AssessmentBoundary} from "react";
const AssessmentUpdates=loadAssessment(()=>import("../assessments/Links"));
import { useCallback, useEffect, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import FeatureIcon from "../components/FeatureIcon";
import { announceNotificationsChanged } from "../components/NotificationBell";
import { initialsOf } from "../components/circle/StudentCard";
import { actorLabel, unreadCountOf } from "../lib/notifications";
import { Link } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from "../lib/dataAccess";

import "./notifications.css";

function timeLabel(createdAt: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(() => {
    if (!user) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setError(null);
    setLoading(true);
    getMyNotifications().then((result) => {
      if (cancelled) return;
      if (result.error) setError(result.error);
      setNotifications(result.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => load(), [load]);

  const unreadOnPage = unreadCountOf(notifications);

  async function markRead(notificationId: string) {
    setBusyId(notificationId);
    setActionError(null);
    const result = await markNotificationRead(notificationId);
    setBusyId(null);
    if (result.error) return setActionError(result.error);
    setNotifications(items => items.map(item => item.id === notificationId ? {...item, read: true} : item));
    announceNotificationsChanged();
  }

  async function markAll() {
    setMarkingAll(true);
    setActionError(null);
    const result = await markAllNotificationsRead();
    setMarkingAll(false);
    if (result.error) return setActionError(result.error);
    setNotifications(items => items.map(item => ({...item, read: true})));
    announceNotificationsChanged();
  }

  const visible = notifications.filter(item => !unreadOnly || !item.read);
  const busy = markingAll || busyId !== null;
  return (
    <PageShell title="Notifications | JAVLIN" description="Connection requests and acceptances, newest first.">
      <section className="inbox" aria-label="Notifications">
        <header>
          <span><FeatureIcon name="notification" className="h-5 w-5" /></span>
          <h1>Notifications</h1>
          {user && unreadOnPage > 0 && <button type="button" onClick={markAll} disabled={busy}>
            {markingAll ? "Marking…" : "Mark all as read"}
          </button>}
        </header>
              {user && <AssessmentBoundary fallback={null}><AssessmentUpdates/></AssessmentBoundary>}
        {authLoading || loading ? <p className="inbox-empty" role="status">Loading notifications…</p> : !user ? (
          <div className="inbox-empty">
            <p>Sign in to see your connection requests and updates.</p>
            <Link href="/login?next=%2Fnotifications" className="btn-primary">Sign in</Link>
          </div>
        ) : error ? (
          <p role="alert">Couldn’t load your notifications. {error}</p>
        ) : (
          <>
            <div className="inbox-filters" role="group" aria-label="Show notifications">
              <button aria-pressed={!unreadOnly} onClick={()=>setUnreadOnly(false)}>All</button>
              <button aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(true)}>
                Unread <b aria-live="polite">{unreadOnPage}</b>
              </button>
            </div>
            {actionError && <p role="alert">{actionError}</p>}
            {!visible.length ? (
              <div className="inbox-empty" role="status">
                <p>{unreadOnly ? "No unread notifications." : "You’re all caught up."}</p>
                <Link href="/circle">Find people on Circle <Icon name="arrow" /></Link>
              </div>
            ) : (
              <ul>
                {visible.map(item => (
                  <li key={item.id} className={item.read ? "" : "is-new"}>
                    <span className="inbox-avatar">{item.actor ? initialsOf(item.actor.fullName) : <Icon name="users" />}</span>
                    <div>
                      <p>{item.actor ? (
                        <Link href={"/circle/" + item.actor.userId}>{item.actor.fullName}</Link>
                      ) : <strong>{actorLabel(item)}</strong>} {item.message}</p>
                      <div className="inbox-meta">
                        {!item.read && <b>New</b>}
                        <time dateTime={item.createdAt}>{timeLabel(item.createdAt)}</time>
                        {item.type === "connection_request" && item.connectionId && (
                          <Link href="/circle/connections">Review request <Icon name="arrow" /></Link>
                        )}
                      </div>
                    </div>
                    {!item.read && (
                      <button type="button" onClick={()=>markRead(item.id)} disabled={busy}
                        aria-label={"Mark as read – " + actorLabel(item)} title="Mark as read">
                        {busyId === item.id ? "…" : <Icon name="check" />}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </PageShell>
  );
}
