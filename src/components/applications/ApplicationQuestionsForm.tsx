import { QUESTION_LIMITS, type AnswerMap, type AnswerValue, type FormQuestion } from "../../lib/applications/questions";
import { authInput } from "../auth/authStyles";

/**
 * Renders the admin-configured questions for ONE internship. Used by the student
 * application (step 2) and, read-only-in-effect, by the admin's live preview, so the
 * two can never drift apart.
 */
export default function ApplicationQuestionsForm({
  questions, answers, errors, onChange, idPrefix = "q", disabled = false,
}: {
  questions: FormQuestion[];
  answers: AnswerMap;
  errors: Record<string, string>;
  onChange: (id: string, value: AnswerValue) => void;
  idPrefix?: string;
  disabled?: boolean;
}) {
  if (!questions.length) {
    return <p className="text-[13px] text-ink-600">This internship has no extra questions. Continue to review your application.</p>;
  }
  return (
    <div className="grid gap-5">
      {questions.map((q, i) => {
        const id = `${idPrefix}-${q.id}`;
        const err = errors[q.id];
        const value = answers[q.id];
        const described = err ? `${id}-err` : undefined;
        return (
          <div key={q.id}>
            {q.type === "yes_no" || q.type === "single_choice" || q.type === "multiple_choice" ? (
              <fieldset aria-describedby={described} aria-invalid={!!err}>
                <legend className="mb-1.5 text-[13.5px] font-semibold text-ink-900">
                  {i + 1}. {q.text}{q.required ? <span className="text-brand-red-ink" aria-label="required"> *</span> : <span className="ml-1 text-[12px] font-normal text-ink-500">(optional)</span>}
                </legend>
                <div className="grid gap-1.5">
                  {(q.type === "yes_no" ? [{ v: "yes", l: "Yes" }, { v: "no", l: "No" }] : (q.options ?? []).map((o) => ({ v: o, l: o }))).map((o) => {
                    const multi = q.type === "multiple_choice";
                    const checked = multi ? Array.isArray(value) && value.includes(o.v) : value === o.v;
                    return (
                      <label key={o.v} className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-[13.5px] ${checked ? "border-brand-blue bg-brand-blue-soft/60" : "border-surface-border bg-white hover:border-ink-300"}`}>
                        <input
                          type={multi ? "checkbox" : "radio"}
                          name={id}
                          disabled={disabled}
                          className="h-4 w-4 accent-brand-blue"
                          checked={checked}
                          onChange={() => {
                            if (multi) {
                              const cur = Array.isArray(value) ? value : [];
                              onChange(q.id, cur.includes(o.v) ? cur.filter((x) => x !== o.v) : [...cur, o.v]);
                            } else onChange(q.id, o.v);
                          }}
                        />
                        <span className="min-w-0 break-words">{o.l}</span>
                      </label>
                    );
                  })}
                </div>
                {!q.required && q.type !== "multiple_choice" && value != null && value !== "" && (
                  <button type="button" disabled={disabled} onClick={() => onChange(q.id, null)} className="mt-1 text-[12px] font-bold text-brand-blue hover:underline">Clear answer</button>
                )}
              </fieldset>
            ) : (
              <>
                <label htmlFor={id} className="mb-1.5 block text-[13.5px] font-semibold text-ink-900">
                  {i + 1}. {q.text}{q.required ? <span className="text-brand-red-ink" aria-label="required"> *</span> : <span className="ml-1 text-[12px] font-normal text-ink-500">(optional)</span>}
                </label>
                {q.type === "long_text" ? (
                  <>
                    <textarea
                      id={id} disabled={disabled} rows={5} maxLength={QUESTION_LIMITS.longAnswer + 200}
                      aria-invalid={!!err} aria-describedby={described}
                      className={`${authInput} h-auto min-h-[110px] py-2 leading-snug sm:h-auto`}
                      value={typeof value === "string" ? value : ""} onChange={(e) => onChange(q.id, e.target.value)}
                    />
                    <p className="mt-1 text-right text-[11.5px] text-ink-500">{(typeof value === "string" ? value.length : 0)}/{QUESTION_LIMITS.longAnswer}</p>
                  </>
                ) : (
                  <input
                    id={id} disabled={disabled}
                    type={q.type === "number" ? "number" : "text"} inputMode={q.type === "number" ? "decimal" : undefined} step={q.type === "number" ? "any" : undefined}
                    maxLength={q.type === "short_text" ? QUESTION_LIMITS.shortAnswer + 50 : undefined}
                    aria-invalid={!!err} aria-describedby={described} className={authInput}
                    value={typeof value === "string" || typeof value === "number" ? String(value) : ""}
                    onChange={(e) => onChange(q.id, e.target.value)}
                  />
                )}
              </>
            )}
            {err && <p id={`${id}-err`} role="alert" className="mt-1 text-[12.5px] font-medium text-brand-red-ink">{err}</p>}
          </div>
        );
      })}
    </div>
  );
}
