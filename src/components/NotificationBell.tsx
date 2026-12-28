import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import PackIcon from "./ui/Icon";
import { Link, useLocation } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import { getUnreadNotificationCount } from "../lib/dataAccess";
import { describeNotification, mapNotificationRow, type NotificationRecord } from "../lib/notifications";
import { supabase } from "../lib/supabase";

export const NOTIFICATIONS_CHANGED = "javlin:notifications-changed";
export const NOTICE_RECEIVED = "javlin:notice-received";

export function announceNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
}

let channelSequence = 0;
const Unread = createContext(0);
export const useUnreadNotificationCount = () => useContext(Unread);

// One subscription for the whole app, including both responsive bell buttons.
export function NotificationProvider({children}: {children: ReactNode}) {
  const id = useAuth().user?.id;
  const [value, setValue] = useState({id, count:0});
  const { path } = useLocation();
  const inTest = path.startsWith("/assessment/");
  useEffect(() => {
    const db = supabase;
    if (!id || !db || inTest) return;
    let active = true;
    let pending = 0;
    let subscribed = false;
    let fallback: number | undefined;
    let refreshTimer: number | undefined;
    let channel: ReturnType<typeof db.channel> | null = null;

    async function refresh() {
      const request = ++pending;
      const result = await getUnreadNotificationCount();
      if (!result.error && active && request === pending) setValue({id, count:result.data});
    }
    function schedule() {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(refresh, 150);
    }
    function disconnect() {
      window.clearInterval(fallback);
      if (channel) void db!.removeChannel(channel);
      channel = null;
      subscribed = false;
    }
    function connect() {
      if (document.hidden) { disconnect(); return; }
      if (channel) return;
      schedule();
      // A fast tab switch can reconnect before the last channel finishes leaving.
      const stream = db!.channel("activity:" + ++channelSequence);
      channel = stream;
      const filter = {schema:"public", table:"student_notifications", filter:"user_id=eq." + id};
      stream.on("postgres_changes", {...filter, event:"INSERT"}, event => {
        if (!active || channel !== stream || document.hidden) return;
        const row = mapNotificationRow(event.new);
        if (!row || row.userId !== id) return;
        announceNotificationsChanged();
        if (!row.readAt) window.dispatchEvent(new CustomEvent<NotificationRecord>(NOTICE_RECEIVED, {
          detail: describeNotification(row),
        }));
      }).on("postgres_changes", {...filter, event:"UPDATE"}, () => {
        if (active && channel === stream) announceNotificationsChanged();
      }).subscribe(status => {
        if (channel !== stream || !active) return;
        subscribed = status === "SUBSCRIBED";
        if (subscribed) announceNotificationsChanged();
      });
      // If WebSockets are blocked, refresh only in a visible authenticated tab.
      fallback = window.setInterval(() => { if (!subscribed && !document.hidden) announceNotificationsChanged(); }, 60000);
    }
    connect();
    window.addEventListener(NOTIFICATIONS_CHANGED, schedule);
    document.addEventListener("visibilitychange", connect);
    window.addEventListener("focus", schedule);
    return () => {
      active = false;
      window.clearTimeout(refreshTimer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, schedule);
      document.removeEventListener("visibilitychange", connect);
      window.removeEventListener("focus", schedule);
      disconnect();
    };
  }, [id, inTest]);

  useEffect(() => { if (id && !inTest) announceNotificationsChanged(); }, [id, path, inTest]);
  return <Unread.Provider value={id && value.id === id ? value.count : 0}>{children}</Unread.Provider>;
}

function badgeLabel(count: number): string {
  return count > 9 ? "9+" : String(count);
}

export default function NotificationBell({ className = "" }: { className?: string }) {
  const unread = useUnreadNotificationCount();
  const { path } = useLocation();

  const isActive = path === "/notifications" || path.startsWith("/notifications/");

  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      className={`nav-control relative inline-flex items-center justify-center rounded-xl transition-colors duration-200 min-h-[44px] min-w-[44px] ${
        isActive
          ? "text-brand-blue bg-brand-blue-soft"
          : "text-ink-900 hover:text-brand-blue hover:bg-brand-blue-soft/60"
      } ${className}`}
    >
      <PackIcon name="notifications" filled={isActive} size={24} className="h-6 w-6" />
      {unread > 0 && (
        <span
          className="absolute -top-0.5 right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF7A30] px-1 text-[12px] font-black leading-none text-brand-navy"
          aria-hidden="true"
        >
          {badgeLabel(unread)}
        </span>
      )}
    </Link>
  );
}
