// Explicit opt-in only. Keep contact details, general answers, credentials and
// file contents out of browser storage. Reject expired or malformed drafts.
const prefix = "javlin.form.v1.";
const lifetime = 60*60*1000;
const limits = {fullName:120, collegeId:128, college:180, course:180, yearOfStudy:24};
type Basics = Partial<Record<keyof typeof limits,string>>;
type DraftKind = "profile" | `event-${string}`;

function key(owner:string, kind:DraftKind) {
  return prefix+owner+"."+kind;
}
function clean(input:Basics):Basics {
  const out:Basics={};
  for (const name of Object.keys(limits) as (keyof Basics)[]) {
    const value=input[name];
    if (typeof value==="string" && value.trim() && value.length<=limits[name]) out[name]=value;
  }
  return out;
}
export function forgetDraft(owner:string,kind:DraftKind) {
  try { sessionStorage.removeItem(key(owner,kind)); } catch { /* Storage is optional. */ }
}
export function saveDraft(owner:string,kind:DraftKind,values:Basics) {
  if (!owner) return false;
  try {
    sessionStorage.setItem(key(owner,kind), JSON.stringify({expires:Date.now()+lifetime,values:clean(values)}));
    return true;
  } catch { return false; }
}
export function readDraft(owner:string,kind:DraftKind):Basics|null {
  if (!owner) return null;
  try {
    const entry=JSON.parse(sessionStorage.getItem(key(owner,kind))??"null");
    if (entry && Number.isFinite(entry.expires) && entry.expires>Date.now() &&
        entry.expires<=Date.now()+lifetime) return clean(entry.values);
  } catch { /* No drafts in unavailable storage. */ }
  forgetDraft(owner,kind);
  return null;
}
export function keepDraftsFor(owner:string|null) {
  try {
    for (let i=sessionStorage.length-1;i>=0;i--) {
      const k=sessionStorage.key(i);
      if (!k?.startsWith(prefix)) continue;
      if (!owner || !k.startsWith(prefix+owner+".")) sessionStorage.removeItem(k);
      else readDraft(owner,k.slice((prefix+owner+".").length) as DraftKind);
    }
  } catch { /* Sign-out also works with storage disabled. */ }
}
