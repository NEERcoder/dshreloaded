import { useEffect } from "react";
import { useLocation } from "../lib/router";

function visibleMain() {
  return Array.from(document.querySelectorAll("main")).find(e=>e.getClientRects().length);
}

export function SkipLink() {
  return <a className="skip-javlin" href="#main-content" onClick={event=>{
    const main=visibleMain();
    if(!main) return;
    event.preventDefault();
    main.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:"instant"});
  }}>Skip to main content</a>;
}

// This runs with the destination inside Suspense, after the outgoing page has gone.
let lastPage=window.location.pathname;
export function RouteFocus({path}:{path:string}) {
  const {path:active}=useLocation();
  useEffect(()=>{
    if(active!==path || path===lastPage) return;
    lastPage=path;
    const main=visibleMain();
    if(!main || document.querySelector("dialog[open]") || main.querySelector("input:focus,textarea:focus,select:focus")) return;
    const heading=Array.from(main.querySelectorAll<HTMLElement>("h1")).find(h=>h.getClientRects().length);
    const target=heading ?? main;
    target.tabIndex=-1;
    target.focus({preventScroll:true});
  },[path,active]);
  return null;
}
