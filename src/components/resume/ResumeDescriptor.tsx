import { PROVIDER_LABEL, TEMPLATES } from "../../lib/resume/schema";
import type { ResumeRecord } from "../../lib/resumeAccess";

/** "JAVLIN resume · Minimal" or "Google Drive link" — what kind of thing this is. */
export function resumeTypeLabel(r: Pick<ResumeRecord, "kind" | "template" | "externalProvider">): string {
  if (r.kind === "external") return `${r.externalProvider ? PROVIDER_LABEL[r.externalProvider] : "External"} link`;
  const t = TEMPLATES.find((x) => x.id === r.template);
  return `JAVLIN resume${t ? ` · ${t.name}` : ""}`;
}

export function DefaultBadge() {
  return <span className="rounded-full bg-brand-red-soft px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-brand-red-ink">Default</span>;
}
