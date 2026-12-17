import QuestionBuilder from "./QuestionBuilder";
import { validateCompanyUrl, type ApplicationMode } from "../../lib/applications/mode";
import type { DraftQuestion } from "../../lib/applications/questions";

/**
 * "Application Method" section of the internship form. Exactly two choices:
 *   Apply on Company Website — a company URL; Apply Now goes straight there. No JAVLIN
 *                              resume step, questions or application record.
 *   Apply with JAVLIN        — an internal application with admin-defined questions.
 *
 * Switching only affects FUTURE clicks. Questions already configured stay stored (hidden
 * while the mode is external) and nothing that was ever submitted is touched.
 */
export default function ApplicationMethodEditor({
  mode, onModeChange, url, onUrlChange, urlTouched, drafts, onDraftsChange, draftErrors, listError, loadingQuestions, questionLoadError, onRetryQuestions, isEditing,
}: {
  mode: ApplicationMode; onModeChange: (m: ApplicationMode) => void;
  url: string; onUrlChange: (u: string) => void; urlTouched: boolean;
  drafts: DraftQuestion[]; onDraftsChange: (d: DraftQuestion[]) => void; draftErrors: Record<string, string>; listError: string | null;
  loadingQuestions: boolean; questionLoadError: string | null; onRetryQuestions?: () => void; isEditing: boolean;
}) {
  const checked = validateCompanyUrl(url);
  const urlError = urlTouched && !checked.ok ? checked.message : null;

  return (
    <fieldset className="rounded-xl border border-surface-border p-4 sm:p-5">
      <legend className="px-1 text-[13px] font-extrabold uppercase tracking-wider text-ink-600">Application method</legend>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Application method">
        {([
          { id: "external", title: "Apply on Company Website", note: "Apply Now opens the company’s own application page immediately." },
          { id: "javlin", title: "Apply with JAVLIN", note: "Students apply inside JAVLIN with a saved resume and your questions." },
        ] as const).map((o) => (
          <label key={o.id} className={`flex min-h-[64px] cursor-pointer items-start gap-3 rounded-xl border p-3 ${mode === o.id ? "border-brand-blue bg-brand-blue-soft/50" : "border-surface-border hover:border-ink-300"}`}>
            <input type="radio" name="application-mode" value={o.id} checked={mode === o.id} onChange={() => onModeChange(o.id)} className="mt-1 h-4 w-4 accent-brand-blue" />
            <span><span className="block text-[14px] font-extrabold text-ink-900">{o.title}</span><span className="block text-[12.5px] text-ink-600">{o.note}</span></span>
          </label>
        ))}
      </div>

      {mode === "external" ? (
        <div className="mt-4">
          <label htmlFor="company-application-url" className="field-label">Company application URL <span className="text-brand-red-ink">*</span></label>
          <div className="flex gap-2">
            <input
              id="company-application-url" type="text" inputMode="url" autoComplete="off" spellCheck={false} aria-required="true" value={url} onChange={(e) => onUrlChange(e.target.value)}
              aria-invalid={!!urlError} aria-describedby="company-url-help" className="field-input" placeholder="https://company.com/careers/apply"
            />
            {checked.ok ? (
              <a href={checked.url} target="_blank" rel="noopener noreferrer" className="btn-outline-blue shrink-0 px-3 text-[12.5px] font-bold">Open</a>
            ) : (
              <button type="button" disabled className="btn-outline-blue shrink-0 px-3 text-[12.5px] font-bold opacity-50">Open</button>
            )}
          </div>
          <p id="company-url-help" className={`mt-1 text-[12px] ${urlError ? "font-medium text-brand-red-ink" : "text-ink-500"}`} role={urlError ? "alert" : undefined}>
            {urlError ?? "Must start with https://. Students go straight to this page. JAVLIN records nothing for these clicks."}
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <h4 className="text-[13px] font-extrabold text-ink-900">Application questions</h4>
          <p className="mb-3 text-[12.5px] text-ink-600">
            Students choose a saved resume (JAVLIN resume or a link), answer these, review and submit. Submitted applications keep their own copy of each
            question and answer, so editing or deleting questions later never changes them.
          </p>
          {loadingQuestions ? <div className="h-16 animate-pulse rounded-lg bg-surface-pale" aria-busy="true" /> : questionLoadError ? (
            <div className="rounded-lg border border-brand-red-ink/20 bg-brand-red-soft/40 p-3" role="alert">
              <p className="text-[12.5px] text-brand-red-ink">Questions were not loaded: {questionLoadError}</p>
              <button type="button" disabled={!onRetryQuestions} onClick={onRetryQuestions} className="btn-outline-blue mt-2 min-h-[36px] px-3 text-[12px] font-bold">
                Retry loading questions
              </button>
            </div>
          ) : (
            <QuestionBuilder drafts={drafts} onChange={onDraftsChange} errors={draftErrors} listError={listError} />
          )}
        </div>
      )}
      {isEditing && (
        <p className="mt-4 rounded-lg bg-surface-soft px-3 py-2 text-[12px] text-ink-600">
          Changing the method affects future applicants only. Existing applications, their resumes and answers are never deleted or rewritten, and stay available to admins and students.
        </p>
      )}
    </fieldset>
  );
}
