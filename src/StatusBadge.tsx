import { statusLabel, type ApplicationStatus } from "../../lib/applicationAccess";

const TONE: Record<ApplicationStatus, string> = {
  submitted: "bg-brand-blue-soft text-brand-blue-dark",
  under_review: "bg-surface-pale text-ink-800",
  shortlisted: "bg-brand-blue text-white",
  selected: "bg-emerald-100 text-emerald-800",
  rejected: "bg-brand-red-soft text-brand-red-ink",
  withdrawn: "bg-surface-soft text-ink-500",
};

export default function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold uppercase tracking-wider ${TONE[status]}`}>{statusLabel(status)}</span>;
}
