import type { MyCompetitionRegistration } from "./dataAccess";

export const progressLabel = {
  registered: "Registered",
  incomplete: "Registration incomplete",
  submitted: "Submitted",
  withdrawn: "Withdrawn",
} as const;
export type Progress = keyof typeof progressLabel | "qualified" | "not_selected" | `Play round ${number}` | `Resume round ${number}` | `Round ${number} live`;
export type RoundAction = {round?:number;paper?:string;started?:boolean;result?:string;missing?:number;locked?:boolean};
export function progressText(status:Progress){
  if(status==="qualified")return "Shortlisted";
  if(status==="not_selected")return "Not qualified";
  return progressLabel[status as keyof typeof progressLabel] || status;
}
export function progressOf(entry:Pick<MyCompetitionRegistration,"status"|"submitted"|"action">):Progress{
  if(entry.status!=="registered")return entry.status;
  const a=entry.action;
  if(a?.result==="not_selected")return "not_selected";
  if(a?.round)return !a.paper ? `Round ${a.round} live` : a.started ? `Resume round ${a.round}` : `Play round ${a.round}`;
  if(a?.result==="qualified")return "qualified";
  return entry.submitted || a?.result==="submitted" || a?.result==="completed" ? "submitted" : "registered";
}
export function rosterHint(count: number, min: number, max?: number | null) {
  const left = min - count;
  if (left > 0) return `Add ${left} more member${left === 1 ? "" : "s"} to complete registration.`;
  if (max && count > max) return `Remove ${count - max} to meet the team limit.`;
  if (max === count) return "Team full";
  if (max) return `${max-count} open spot${max-count === 1 ? "" : "s"}`;
  return "Minimum reached";
}
