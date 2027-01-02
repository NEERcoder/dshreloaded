import { lazy, Suspense, useRef, useLayoutEffect, createContext, useContext, useEffect, useState, type ReactNode } from "react";
import PackIcon from "./ui/Icon";
import { useLocation } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import { getUnreadNotificationCount, markAllNotificationsRead } from "../lib/dataAccess";
import { describeNotification, mapNotificationRow, type NotificationRecord } from "../lib/notifications";
import { supabase } from "../lib/supabase";

import DialogLayer from "./DialogLayer";
import Icon from "./Icon";
import "../pages/notifications.css";

const NotificationFeed=lazy(()=>import("./NotificationFeed"));
const InboxOpen=createContext(false);
const OPEN="javlin:open-notifications";
export const NOTIFICATIONS_CHANGED = "javlin:notifications-changed";
export const NOTICE_RECEIVED = "javlin:notice-received";

export function announceNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
}

let channelSequence = 0;
export const ChatCount=createContext(0);
const Unread = createContext(0);
export const useUnreadNotificationCount = () => useContext(Unread);

// One subscription for the whole app, including both responsive bell buttons.
export function NotificationProvider({children}: {children: ReactNode}) {
  const id = useAuth().user?.id;
  const [value, setValue] = useState({id, count:0, chats:0});
  const { path,search,navigate } = useLocation();
  const [opened,setOpened]=useState(false);
  useEffect(()=>{
    const show=()=>setOpened(true);
    window.addEventListener(OPEN,show);
    return ()=>window.removeEventListener(OPEN,show);
  },[]);
  const fromPush=useRef(false);
  useEffect(()=>{
    if (path==="/notifications") {
      navigate("/",{replace:true});
      // A legacy push link opens the same overlay on the home page.
      fromPush.current=true;
      return;
    }
    setOpened(fromPush.current);
    fromPush.current=false;
  },[path,search,navigate]);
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
      const [result,badge] = await Promise.all([getUnreadNotificationCount(),db!.rpc("student_chat",{action:"unread"})]);
      if (!result.error && active && request === pending) setValue(prev=>({id,count:result.data,chats:typeof badge.data==="number"?badge.data:prev.id===id?prev.chats:0}));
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
  return <Unread.Provider value={id && value.id === id ? value.count : 0}>
    <InboxOpen.Provider value={opened}><ChatCount.Provider value={id&&value.id===id?value.chats:0}>{children}</ChatCount.Provider></InboxOpen.Provider>
    {opened && <InboxLayer close={()=>setOpened(false)}/>}
  </Unread.Provider>;
}

function badgeLabel(count: number): string {
  return count > 9 ? "9+" : String(count);
}

export default function NotificationBell({ className = "" }: { className?: string }) {
  const unread = useUnreadNotificationCount();
  const isActive=useContext(InboxOpen);

  return (
    <button type="button" data-hint="" data-notice-bell aria-haspopup="dialog" aria-expanded={isActive}
      onClick={()=>window.dispatchEvent(new Event(OPEN))}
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
    </button>
  );
}

function InboxLayer({close}:{close:()=>void}) {
  const panel=useRef<HTMLElement>(null);
  const userId=useAuth().user?.id;
  const [syncError,setSyncError]=useState(false);
  const [retry,setRetry]=useState(0);
  // Opening marks every unread row for this account, even if the panel is
  // dismissed before its lazy feed finishes loading. Never write on UPDATE.
  useEffect(()=>{
    if(!userId) return;
    let current=true;
    const mark=()=>{
      if(!current) return;
      void markAllNotificationsRead(userId).then(result=>{
        if(!result.error) announceNotificationsChanged();
        if(current) setSyncError(!!result.error);
      }).catch(()=>{if(current)setSyncError(true)});
    };
    queueMicrotask(mark);
    window.addEventListener(NOTICE_RECEIVED,mark);
    return ()=>{current=false;window.removeEventListener(NOTICE_RECEIVED,mark)};
  },[userId,retry]);
  useLayoutEffect(()=>{
    const align=()=>{
      const box=panel.current!;
      const bell=Array.from(document.querySelectorAll<HTMLElement>("[data-notice-bell]")).find(el=>el.getClientRects().length);
      const rect=bell?.getBoundingClientRect();
      const mid=rect ? rect.left+rect.width/2 : window.innerWidth-36;
      const left=Math.max(8,Math.min(window.innerWidth-box.offsetWidth-8,mid-box.offsetWidth+32));
      box.style.left=left+"px";
      box.style.setProperty("--tip",Math.max(21,Math.min(mid-left,box.offsetWidth-21))+"px");
      box.style.setProperty("--top",Math.max(8,Math.min((rect?.bottom ?? 52)+8,window.innerHeight-170))+"px");
    };
    align();
    window.addEventListener("resize",align);
    return ()=>window.removeEventListener("resize",align);
  },[]);
  return <DialogLayer labelledBy="inbox-heading" initial=".inbox-close" dismiss={close}>
    <div className="inbox-shade" onClick={e=>{if(e.target===e.currentTarget)close();}}>
      <section ref={panel} className="inbox" onClick={e=>{if((e.target as Element).closest("a"))close();}}>
        <header><h2 id="inbox-heading">Notifications</h2>
          <button type="button" className="inbox-close" aria-label="Close notifications" onClick={close}><Icon name="close"/></button>
        </header>
        <div className="inbox-scroll">
          {syncError && <p role="alert">Couldn’t sync read status. <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>}
          <Suspense fallback={<p className="inbox-empty" role="status">Loading notifications…</p>}><NotificationFeed/></Suspense>
        </div>
      </section>
    </div>
  </DialogLayer>;
}
