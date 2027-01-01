import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "../lib/router";
import { installTicketCounter } from "../lib/ticketMetric";
import { publicSection } from "../lib/measurement";
import { readChoice, subscribeChoice, usageChoice } from "../lib/usageChoice";

const measurement=import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "G-GJEY9HP0QG";

// One isolated document per public section. The Google script never runs in
// the app's origin or gets access to forms, local storage or the parent DOM.
export default function UsageMeter() {
  const {path}=useLocation();
  const choice=useSyncExternalStore(subscribeChoice,usageChoice);
  const section=publicSection(path);
  useEffect(()=>{
    if (choice!=="allow" || !section || !/^G-[A-Z0-9]+$/.test(measurement)) return;
    const frame=document.createElement("iframe");
    frame.hidden=true;
    frame.tabIndex=-1;
    frame.title="Optional analytics";
    frame.setAttribute("aria-hidden","true");
    frame.setAttribute("sandbox","allow-scripts");
    frame.referrerPolicy="no-referrer";
    frame.srcdoc='<meta name="referrer" content="no-referrer"><base href="/">'+
      '<script src="/usage.js" data-group="'+section+'" data-destination="'+measurement+'"></script>';
    // The destination has an opaque origin. Only a fixed, non-personal signal
    // goes to that window. Its script checks the parent's origin and identity.
    let ready=false;
    let waiting=0;
    function signal() {
      if (!ready) {waiting++;return;}
      if (readChoice()==="allow" && usageChoice()==="allow")
        frame.contentWindow?.postMessage("event_registration_complete","*");
    }
    frame.onload=()=>{
      ready=true;
      for(let i=0;i<waiting;i++) signal();
      waiting=0;
    };
    const stop=section==="events" ? installTicketCounter(signal) : undefined;
    const start=requestAnimationFrame(()=>{
      if (readChoice()==="allow") document.body.append(frame);
    });
    return ()=>{
      stop?.();
      frame.onload=null;
      cancelAnimationFrame(start);
      frame.remove();
    };
  },[choice,section]);
  return null;
}
