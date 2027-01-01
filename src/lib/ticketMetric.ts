import {choiceRevision, readChoice, usageChoice} from "./usageChoice.ts";

type Sink = () => void;
let active:Sink | undefined;

export function installTicketCounter(send:Sink) {
  active=send;
  return ()=>{if (active===send) active=undefined;};
}

// Capture only the current consented sink, never the ticket, account or form.
// An interrupted response can be checked repeatedly, but counted only once.
export function beginTicketCount() {
  const sink=active;
  if (!sink || usageChoice()!=="allow" || readChoice()!=="allow") return;
  const revision=choiceRevision();
  let counted=false;
  return ()=>{
    if (counted || revision!==choiceRevision() || active!==sink || usageChoice()!=="allow" || readChoice()!=="allow") return;
    counted=true;
    try { sink(); } catch { /* Analytics cannot affect registration. */ }
  };
}
