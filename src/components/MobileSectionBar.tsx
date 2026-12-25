import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "../lib/router";
import Icon from "./Icon";
import PackIcon from "./ui/Icon";
import { SECTION_TABS, type SidebarNavItem } from "../lib/sidebarNav";
import { showMobileSectionBar } from "../lib/listCta";

const destinations: SidebarNavItem[] = [
  ...SECTION_TABS.filter((item) => item.id !== "all"),
  { href: "/explore", label: "Colleges", icon: "building" },
  { href: "/college-videos", label: "College Videos", icon: "play" },
  { href: "/mentors", label: "Meet Mentors", icon: "users" },
  { href: "/college-reviews", label: "College reviews", icon: "star" },
  { href: "/hackathons", label: "Hackathons", icon: "trophy" },
  { href: "/crew", label: "Find a team", icon: "users" },
  { href: "/pulse", label: "Pulse", icon: "newspaper", pack: "pulse" },
  { href: "/applications", label: "My applications", icon: "book" },
];

function isEditableFocused() {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement)) return false;
  return (
    focused.tagName === "INPUT" ||
    focused.tagName === "TEXTAREA" ||
    focused.tagName === "SELECT" ||
    focused.isContentEditable
  );
}

export default function MobileSectionBar() {
  const { path } = useLocation();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const shrunk = viewport.height < window.innerHeight - 120 || viewport.height < window.innerHeight * 0.75;
      setKeyboardOpen(shrunk && isEditableFocused());
    };
    viewport.addEventListener("resize", update);
    update();
    return () => viewport.removeEventListener("resize", update);
  }, []);

  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const holdTimer = useRef<number>();
  function cancelHold() {
    window.clearTimeout(holdTimer.current);
  }
  function reveal() {
    cancelHold();
    const dialog = sheet.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    dialog.scrollTop = 0;
    setOpen(true);
  }
  useEffect(() => cancelHold, [path]);
  useEffect(() => {
    const media = matchMedia("(min-width: 768px)");
    const close = () => { sheet.current?.close(); setOpen(false); };
    close();
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, [path]);

  if (!showMobileSectionBar(path)) return null;

  const exploring = path !== "/" && path !== "/dashboard";
  return (
    <>
      <nav className={`mobile-section-bar${keyboardOpen ? " is-keyboard-hidden" : ""}`} aria-label="Sections">
        <Link href="/" aria-current={path === "/" ? "page" : undefined}
          onClick={() => { if (path === "/") window.scrollTo({ top: 0 }); }}>
          <Icon name="home" /> Home
        </Link>
        <button type="button" className={exploring ? "is-active" : ""} aria-haspopup="dialog"
          aria-expanded={open} aria-controls="explore-sheet"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            cancelHold();
            holdTimer.current = window.setTimeout(reveal, 360);
          }}
          onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerLeave={cancelHold}
          onContextMenu={(event) => event.preventDefault()} onClick={reveal}>
          <Icon name="compass" /> Explore
        </button>
        <Link href="/dashboard" aria-current={path === "/dashboard" ? "page" : undefined}>
          <PackIcon name="dashboard" size={20} /> Dashboard
        </Link>
      </nav>
      <dialog ref={sheet} id="explore-sheet" aria-labelledby="explore-title" data-swipe-ignore
        onClose={() => setOpen(false)} onClick={(event) => {
          if (event.target === event.currentTarget) sheet.current?.close();
        }}>
        <div className="explore-sheet__content">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="explore-title">Explore</h2>
            <button type="button" aria-label="Close Explore" onClick={() => sheet.current?.close()}>
              <Icon name="close" className="h-5 w-5" />
            </button>
          </div>
          <nav aria-label="Explore sections">
            {destinations.map((item, index) => (
              <Link key={item.href} href={item.href!} style={{ animationDelay: `${45+Math.floor(index/2)*23}ms` }} aria-current={path === item.href ? "page" : undefined}
                onClick={() => sheet.current?.close()}>
                {item.pack ? <PackIcon name={item.pack} size={20} /> : <Icon name={item.icon} />}
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </dialog>
    </>
  );
}
