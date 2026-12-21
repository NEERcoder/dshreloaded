import Icon from "../Icon";
import { Link } from "../../lib/router";

/** Slim entry point to resume management, shown only on the Internships section. */
export default function ResumeEntryStrip() {
  return (
    <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-surface-border bg-white px-3.5 py-2">
      <p className="min-w-0 text-[12.5px] text-ink-700 sm:text-[13px]">
        <strong className="block font-extrabold text-ink-900">Your resumes.</strong>
        <span className="hidden sm:inline">Save them once and reuse them when an internship applies with JAVLIN.</span>
        <span className="sm:hidden">Save them once.</span>
      </p>
      <div className="flex shrink-0 gap-1.5">
        <Link href="/applications" className="btn-ghost btn-xs min-h-[36px] px-3 text-[12.5px] font-bold">Applications</Link>
        <Link href="/resumes" className="btn-outline-blue btn-xs min-h-[36px] px-3 text-[12.5px] font-bold">
          <Icon name="briefcase" className="h-3.5 w-3.5" /> My resumes
        </Link>
      </div>
    </div>
  );
}
