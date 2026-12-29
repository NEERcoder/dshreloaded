import {ChatCount} from "./NotificationBell";
import { useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "../lib/router";
import Icon from "./Icon";
import PackIcon from "./ui/Icon";
import { showMobileSectionBar } from "../lib/listCta";
import { exploreLinks } from "../lib/discoveryLinks";

export default function MobileSectionBar() {
  const unread=useContext(ChatCount);
  const { path } = useLocation();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState("");
  const dock = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const hold = useRef<number>();
  const held = useRef(false);
  const cancel = () => window.clearTimeout(hold.current);

  function close() {
    cancel();
    setPreview("");
    setOpen(false);
  }

  useEffect(() => {
    const viewport = window.visualViewport;
    const media = matchMedia("(min-width: 768px)");
    const update = () => {
      const input = document.activeElement?.matches("input, textarea, select, [contenteditable=true]");
      const hidden = !!(input && viewport && viewport.height < window.innerHeight - 120);
      setKeyboardOpen(hidden);
      if (media.matches) close();
    };
    update();
    viewport?.addEventListener("resize", update);
    media.addEventListener("change", update);
    document.addEventListener("focusin", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      media.removeEventListener("change", update);
      document.removeEventListener("focusin", update);
    };
  }, []);

  useEffect(() => {
    if (!exploreLinks.some(link=>path===link.href)) close();
    else setPreview("");
    return cancel;
  }, [path]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!dock.current?.contains(event.target as Node)) {
        setPreview("");
        if (!exploreLinks.some(link=>link.href===window.location.pathname)) close();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { close(); trigger.current?.focus({preventScroll:true}); }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);

    };
  }, [open]);

  if (!showMobileSectionBar(path)) return null;
  const exploring = path.startsWith("/explore/") || exploreLinks.some(link => path === link.href);
  const circle = path === "/circle" || path.startsWith("/circle/");
  const hit = (e: React.PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)
    ?.closest<HTMLAnchorElement>("#explore-sheet a");

  return (
    <div className={"phone-dock" + (keyboardOpen ? " is-keyboard-hidden" : "")} ref={dock} data-swipe-ignore>
      <nav className="mobile-section-bar" aria-label="Sections">
        <Link href="/" aria-current={path === "/" ? "page" : undefined}
          onClick={() => { close(); if (path === "/") window.scrollTo({ top: 0 }); }}>
          <Icon name="home" /> Home
        </Link>
        <button ref={trigger} type="button" className={exploring || open ? "is-active" : ""}
          aria-expanded={open} aria-controls="explore-sheet"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            held.current = false;
            cancel();
            hold.current = window.setTimeout(() => { held.current = true; setOpen(true); }, 300);
          }}
          onPointerMove={event => {
            if (held.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
              setPreview(hit(event)?.getAttribute("aria-label") ?? "");
            }
          }}
          onPointerUp={event => {
            cancel();
            if (held.current) hit(event)?.click();
            setPreview("");
          }}
          onPointerCancel={() => { cancel(); held.current = false; setPreview(""); }}
          onContextMenu={event => event.preventDefault()}
          onClick={event => {
            if (!held.current || event.detail === 0) setOpen(value => !value);
            held.current = false;
          }}
          onKeyDown={event => {
            if (event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              if (event.repeat) return;
              setOpen(true);
              requestAnimationFrame(() => dock.current?.querySelector<HTMLAnchorElement>("#explore-sheet a")?.focus());
            }
          }}>
          <Icon name="compass" /> Explore
        </button>
        <Link className="dock-chat" href="/messages" onClick={close} aria-current={path==="/messages"?"page":undefined}
          aria-label={unread?"Messages, "+unread+" unread":"Messages"}>
          <Icon name="message"/> Messages
          {unread>0&&<span aria-hidden="true">{unread>99?"99+":unread}</span>}
        </Link>
        <Link href="/circle" aria-current={circle ? "page" : undefined} onClick={close}>
          <PackIcon name="circle" size={21} /> Circle
        </Link>
        <Link href="/dashboard" aria-current={path === "/dashboard" ? "page" : undefined} onClick={close}>
          <PackIcon name="dashboard" size={21} /> Dashboard
        </Link>
      </nav>
      <nav id="explore-sheet" aria-label="Explore sections"
        hidden={!open} onPointerLeave={() => setPreview("")}>
        {exploreLinks.map(({href,label,icon}, i) =>
          <Link key={href} href={href} aria-label={label} title={label}
            aria-current={path === href ? "page" : undefined} data-highlight={preview === label}
            onFocus={() => setPreview(label)} onBlur={() => setPreview("")}
            onPointerEnter={e => { if (e.pointerType === "mouse") setPreview(label); }}
            onKeyDown={e => {
              const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
              if (dir) {
                e.preventDefault();
                e.currentTarget.parentElement?.querySelectorAll("a")[(i+dir+exploreLinks.length)%exploreLinks.length].focus();
              }
            }}
            onClick={() => setPreview("")}>
            <Icon name={icon} />
          </Link>
        )}
        {preview && <span aria-hidden="true">{preview}</span>}
      </nav>
    </div>
  );
}
