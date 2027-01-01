// A versioned choice belongs to this browser, never to a student record.
export type Choice="allow"|"decline"|"unset"|"unavailable";
export const choiceKey="javlin.usage.v1";
export function readChoice():Choice {
  try {
    const value=localStorage.getItem(choiceKey);
    return value==="allow" || value==="decline" ? value : "unset";
  } catch {return "unavailable";}
}

let choice=readChoice();
let revision=0;
export const choiceRevision=()=>revision;
const listeners=new Set<()=>void>();
export const usageChoice=()=>choice;
export function subscribeChoice(listener:()=>void) {
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
function update(next:Choice) {
  if (choice===next) return;
  choice=next;
  revision++;
  listeners.forEach(listener=>listener());
}

export function chooseUsage(next:"allow"|"decline") {
  try {
    localStorage.setItem(choiceKey,next);
    if (readChoice()===next) {update(next);return;}
  } catch { /* Blocked or full storage. Do not activate measurement. */ }
  try {localStorage.removeItem(choiceKey);} catch { /* Remain off in this document. */ }
  update("unavailable");
}

if (typeof window!=="undefined") {
  window.addEventListener("storage",e=>{
    if (e.key===choiceKey || e.key===null) update(readChoice());
  });
  window.addEventListener("pageshow",()=>{
    if (choice!=="unavailable") update(readChoice());
  });
}
