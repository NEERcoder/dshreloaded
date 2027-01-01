import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import Icon from "./Icon";
import PackIcon from "./ui/Icon";
import { StudentAvatar } from "./circle/StudentCard";
import { getConnectionSummary } from "../lib/dataAccess";
import { supabase } from "../lib/supabase";

type Identity={id:string;fullName:string;avatarUrl:string|null};

// One small query for both responsive versions of the navbar.
export function useAccountIdentity() {
  const id=useAuth().user?.id;
  const [identity,setIdentity]=useState<Identity|null>(null);
  useEffect(()=>{
    if(!id || !supabase) {setIdentity(null);return;}
    let current=true;
    const saved=(e:Event)=>{
      const item=(e as CustomEvent<Identity>).detail;
      if(item.id!==id)return;
      current=false;
      setIdentity(item);
    };
    window.addEventListener("javlin:identity",saved);
    void supabase.from("profiles").select("full_name,avatar_url").eq("user_id",id).maybeSingle().then(({data})=>{
      if(current && data) setIdentity({id,fullName:data.full_name,avatarUrl:data.avatar_url});
    });
    return ()=>{current=false;window.removeEventListener("javlin:identity",saved)};
  },[id]);
  return identity?.id===id ? identity : null;
}

export function updateIdentity(item:Identity){
  window.dispatchEvent(new CustomEvent("javlin:identity",{detail:item}));
}

export default function AccountMenu({
  profile,
  className = "",
  variant = "desktop",
}: {
  profile:Identity|null;
  className?: string;
  variant?: "desktop" | "phone";
}) {
  const { user, signOut } = useAuth();
  const { path, navigate } = useLocation();
  const [open, setOpen] = useState(false);
  const [connections, setConnections] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [path,user?.id]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        wrapRef.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Connection totals can wait until the menu is needed.
  useEffect(() => {
    if (!open || !user) { setConnections(null); return; }
    let cancelled = false;
    getConnectionSummary().then((r) => !cancelled && !r.error && setConnections(r.data.connections));
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  async function handleSignOut() {
    setOpen(false);
    await signOut();
    navigate("/");
  }

  const displayName = profile?.fullName || user?.email || "Your account";
  const profileHref = user ? `/circle/${user.id}` : "/login";

  const itemClass =
    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue";

  return (
    <div ref={wrapRef} onBlur={e=>{
      if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }} className={`relative ${className}`}>
      <button
        type="button"
       onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        data-hint="" aria-label={user ? "Account menu" : "Account"}
        className={
          variant === "phone"
            ? "phone-topbar__btn"
            : "flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl p-1 transition-colors duration-200 hover:bg-brand-blue-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        }
      >
        {user ? (
          <StudentAvatar
            src={profile?.avatarUrl ?? null}
            name={displayName}
            className={
              variant === "phone" ? "h-[34px] w-[34px] text-xs" : "h-8 w-8 text-xs ring-2 ring-white"
            }
          />
        ) : (
          <span
            className={
              variant === "phone"
                ? "flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#E6EEFF] text-[#1769FF]"
                : "flex h-8 w-8 items-center justify-center rounded-full bg-brand-blue-pale text-brand-blue"
            }
          >
            <Icon name="user" className="h-5 w-5" strokeWidth={2} />
          </span>
        )}
      </button>

      {open && (
        <div
          role="group" aria-label="Account actions"
          className="glass-card glass-edge absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[280px] max-w-[calc(100vw-20px)] rounded-xl p-1.5 shadow-lift"
        >
          {user ? (
            <>
              <div className="flex items-center gap-3 px-2.5 py-2.5">
                <StudentAvatar src={profile?.avatarUrl ?? null} name={displayName} className="h-12 w-12 shrink-0 text-base ring-2 ring-white" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink-900">{displayName}</p>
                  <p className="truncate text-xs font-medium text-ink-500">{user.email}</p>
                </div>
              </div>
              {connections!=null && <Link href="/circle/connections" onClick={()=>setOpen(false)}
                className="flex items-center gap-2 px-2.5 pb-2.5 text-sm font-semibold text-brand-blue">
                <Icon name="users" className="h-4 w-4"/>
                {connections} connection{connections === 1 ? "" : "s"}
              </Link>}
              <div className="my-1 h-px bg-surface-border" />

              <Link href={profileHref} onClick={() => setOpen(false)} className={`${itemClass} text-ink-900 hover:bg-brand-blue-soft hover:text-brand-blue`}>
                <PackIcon name="profile" size={20} className="shrink-0" />
                View Profile
              </Link>
              <Link href="/resumes" onClick={() => setOpen(false)} className={`${itemClass} text-ink-900 hover:bg-brand-blue-soft hover:text-brand-blue`}>
                <PackIcon name="resume" size={20} className="shrink-0" />
                My Resumes
              </Link>
              <Link href="/applications" onClick={() => setOpen(false)} className={`${itemClass} text-ink-900 hover:bg-brand-blue-soft hover:text-brand-blue`}>
                <PackIcon name="applications" size={20} className="shrink-0" />
                My Applications
              </Link>
              <span

                aria-disabled="true"
                title="Coming soon"
                className={`${itemClass} cursor-not-allowed select-none text-ink-400`}
              >
                <Icon name="star" className="h-4 w-4 shrink-0" />
                My Certificates
                <span className="ml-auto rounded-full bg-surface-soft px-1.5 py-0.5 text-[12px] font-black uppercase tracking-wider text-ink-500">Soon</span>
              </span>
              <Link href="/settings" onClick={() => setOpen(false)} className={`${itemClass} text-ink-900 hover:bg-brand-blue-soft hover:text-brand-blue`}>
                <PackIcon name="settings" size={20} className="shrink-0" />
                Settings
              </Link>

              <div className="my-1 h-px bg-surface-border" />
              <button type="button" onClick={handleSignOut} className={`${itemClass} text-ink-600 hover:bg-brand-red-soft hover:text-brand-red-ink`}>
                <Icon name="logout" className="h-4 w-4 shrink-0" />
                Log Out
              </button>
            </>
          ) : (
            <div className="p-1.5">
              <p className="px-2 py-1 text-xs font-semibold text-ink-500">Sign in to view your profile, league and connections.</p>
              <Link href="/login" onClick={() => setOpen(false)} className={`${itemClass} mt-1 bg-brand-blue text-white hover:bg-brand-blue-dark`}>
                <Icon name="user" className="h-4 w-4 shrink-0" />
                Log In
              </Link>
              <Link href="/signup" onClick={() => setOpen(false)} className={`${itemClass} mt-1 text-brand-blue hover:bg-brand-blue-soft`}>
                <Icon name="users" className="h-4 w-4 shrink-0" />
                Sign Up
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
