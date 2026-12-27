import { ResumeSheet } from "../resume/ResumeTemplates";
import { PROVIDER_LABEL } from "../../lib/resume/schema";
import { formatAnswer, questionTypeLabel } from "../../lib/applications/questions";
import { sanitizeExternalUrl } from "../../lib/urlSafety";
import type { ApplicationRecord } from "../../lib/applicationAccess";

const fmt = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) + " IST";
};

/** Renders an application ONLY from its stored snapshots. Never reads live profile/resume/question data. */
export default function SubmittedApplicationView({ app }: { app: ApplicationRecord }) {
  const a = app.applicant;
  const link = app.resume.kind === "external" ? sanitizeExternalUrl(app.resume.url) : undefined;
  return (
    <div className="grid gap-5 text-[13.5px] text-ink-800">
      <section aria-label="Applicant">
        <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-ink-500">Applicant (as submitted)</h3>
        <dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {([
            ["Name", a.fullName], ["Email", a.email], ["College", a.college], ["Course", a.course],
            ["Year of study", a.yearOfStudy ?? "N/A"], ["Graduation year", a.graduationYear ?? "N/A"],
            ["Phone", a.phoneShared && a.phone ? a.phone : "Not shared"],
          ] as const).map(([k, v]) => (
            <div key={k} className="min-w-0"><dt className="text-[11.5px] text-ink-500">{k}</dt><dd className="break-words font-semibold">{String(v) || "N/A"}</dd></div>
          ))}
          <div><dt className="text-[11.5px] text-ink-500">Submitted</dt><dd className="font-semibold">{fmt(app.submittedAt)}</dd></div>
        </dl>
      </section>

      <section aria-label="Resume">
        <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-ink-500">Resume · {app.resumeTitle}</h3>
        {app.resume.kind === "builder" ? (
          <div className="mt-2 overflow-hidden rounded-xl border border-surface-border bg-surface-pale p-2">
            <p className="mb-2 px-1 text-[12px] text-ink-600">JAVLIN resume exactly as it was when the application was submitted.</p>
            <ResumeSheet content={app.resume.content} template={app.resume.template} />
          </div>
        ) : (
          <div className="mt-2 rounded-xl border border-surface-border p-3">
            <p className="font-semibold">{PROVIDER_LABEL[app.resume.provider]} link submitted by the student</p>
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all font-bold text-brand-blue hover:underline">{link}</a>
            ) : <p className="mt-1 break-all text-brand-red-ink">{app.resume.url || "No valid link"}</p>}
            <p className="mt-2 text-[12px] text-ink-600">
              JAVLIN did not download or copy this document. It is hosted by its provider; if the student made it private or changed it after
              applying, you may not be able to open it or may see a different version.
            </p>
          </div>
        )}
      </section>

      <section aria-label="Answers">
        <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-ink-500">Questions and answers (as asked at the time)</h3>
        {app.qa.length === 0 ? <p className="mt-2 text-ink-600">This internship had no extra questions.</p> : (
          <ol className="mt-2 grid gap-3">
            {app.qa.map((q, i) => (
              <li key={`${q.questionId}-${i}`} className="rounded-lg border border-surface-border p-3">
                <p className="font-semibold text-ink-900">{i + 1}. {q.text}</p>
                <p className="text-[11.5px] text-ink-500">{questionTypeLabel(q.type)}{q.required ? " · required" : " · optional"}{q.options ? ` · options: ${q.options.join(", ")}` : ""}</p>
                <p className="mt-1.5 whitespace-pre-wrap break-words">{formatAnswer(q) || <span className="text-ink-500">No answer</span>}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
