import { useEffect, useRef, useState } from "react";
import { useLocation } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import Icon from "./Icon";
import { getStudentProfile } from "../lib/dataAccess";
import { sanitizeExternalUrl } from "../lib/urlSafety";
import { notificationChime } from "../lib/feedback";
import type { NotificationRecord } from "../lib/notifications";
import { announceNotificationsChanged, NOTICE_RECEIVED } from "./NotificationBell";
import {
  getPushPermissionStatus,
  listenForForegroundMessages,
  type ForegroundPushPayload,
} from "../lib/pushNotifications";

function safeRoute(raw: unknown): string {
  return typeof raw === "string" && /^\/[A-Za-z0-9\-/_]*$/.test(raw) && !raw.startsWith("//")
    ? raw
    : "/notifications";
}

/**
 * Foreground push surface, mounted once inside the auth provider. While the
 * tab is open FCM delivers to onMessage (not the service worker), so this
 * shows a single in-app toast and refreshes the notification bell. Background
 * display is the service worker's job; its click handler posts
 * "javlin-push-click" here so an already-open tab routes in place.
 */
export default function PushForeground() {
  const { user } = useAuth();
  const { navigate, path } = useLocation();
  const [toast, setToast] = useState<(ForegroundPushPayload & {photo?:string}) | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    function onSwMessage(event: MessageEvent) {
      const data = event.data as { type?: string; route?: string } | null;
      if (!data || data.type !== "javlin-push-click") return;
      navigate(safeRoute(data.route));
    }
    navigator.serviceWorker.addEventListener("message", onSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onSwMessage);
  }, [navigate]);

  useEffect(() => {
    setToast(null);
    seenRef.current.clear();
    if (!user) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;

    function show(payload: ForegroundPushPayload) {
      if (!active || document.hidden || document.querySelector(".entry-test") || location.pathname.startsWith("/assessment/")) return;
      const key = payload.notificationId ?? `${payload.title}|${payload.body}`;
      if (seenRef.current.has(key)) return;
      if (seenRef.current.size >= 100) seenRef.current.clear();
      seenRef.current.add(key);
      setToast(payload);
      notificationChime(payload.category ?? undefined);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setToast(null), 8000);
    }
    function receive(event: Event) {
      const item = (event as CustomEvent<NotificationRecord>).detail;
      const request = item.type === "connection_request";
      show({title:item.title, body:item.detail || item.group, route:request ? "/notifications" : item.href,
        notificationId:item.id, category:item.group});
      if (request && item.actorId) void getStudentProfile(item.actorId).then(({data})=>{
        if (!active || !data?.isPublic) return;
        setToast(current=>current?.notificationId===item.id
          ? {...current,body:data.fullName || item.detail,photo:sanitizeExternalUrl(data.avatarUrl),route:"/notifications"}
          : current);
      });
    }
    window.addEventListener(NOTICE_RECEIVED, receive);
    if (getPushPermissionStatus() === "granted") void listenForForegroundMessages(payload => {
      if (!active) return;
      show(payload);
      announceNotificationsChanged();
    }).then((fn) => {
      if (active) unsubscribe = fn;
      else fn();
    }).catch(() => { /* The in-app stream works without FCM. */ });

    return () => {
      window.removeEventListener(NOTICE_RECEIVED, receive);
      active = false;
      unsubscribe?.();
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [user?.id]);

  if (!toast || path.startsWith("/assessment/")) return null;

  return (
    <div
      role="status"
      className="fixed top-[calc(64px+env(safe-area-inset-top))] md:top-24 right-4 z-[90] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-surface-border bg-white p-4 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
          {toast.photo ? <img src={toast.photo} alt="" className="h-9 w-9 object-cover rounded-full" onError={()=>setToast(t=>t ? {...t,photo:undefined} : null)}/> : <Icon name="bell" className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-ink-900">{toast.title}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink-600 break-words line-clamp-2">{toast.body}</p>
          <button
            type="button"
            onClick={() => {
              setToast(null);
              navigate(toast.route);
            }}
            className="mt-2 inline-flex min-h-[36px] items-center text-xs font-extrabold text-brand-blue hover:underline"
          >
            View
          </button>
        </div>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => setToast(null)}
          className="shrink-0 rounded-lg p-1.5 text-ink-400 hover:bg-surface-soft hover:text-ink-700"
        >
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}