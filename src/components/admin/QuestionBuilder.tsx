import { useMemo } from "react";
import ApplicationQuestionsForm from "../applications/ApplicationQuestionsForm";
import {
  QUESTION_LIMITS, QUESTION_TYPES, changeDraftType, isChoiceType, moveDraft, newDraftQuestion,
  type AnswerMap, type DraftQuestion, type FormQuestion, type QuestionType,
} from "../../lib/applications/questions";
import { useState } from "react";

/**
 * Admin question builder for an "Apply with JAVLIN" internship: add, edit, delete,
 * reorder, required/optional, choices, publish/unpublish, and a live student preview.
 * It edits a LOCAL list; the list is saved atomically by
 * admin_replace_internship_questions, separately from the internship row.
 * Deleting here never touches submitted applications — they keep their own
 * copy of every question.
 */
export default function QuestionBuilder({
  drafts, onChange, errors, listError, disabled,
}: { drafts: DraftQuestion[]; onChange: (next: DraftQuestion[]) => void; errors: Record<string, string>; listError: string | null; disabled?: boolean }) {
  const [previewAnswers, setPreviewAnswers] = useState<AnswerMap>({});
  const [showPreview, setShowPreview] = useState(true);

  const update = (key: string, patch: Partial<DraftQuestion>) => onChange(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const previewQuestions: FormQuestion[] = useMemo(
    () => drafts.filter((d) => d.active && d.text.trim() && (!isChoiceType(d.type) || d.options.filter((o) => o.trim()).length >= 2)).map((d) => ({
      id: d.key, type: d.type, text: d.text.trim(), required: d.required, options: isChoiceType(d.type) ? d.options.map((o) => o.trim()).filter(Boolean) : null,
    })),
    [drafts]
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-ink-700">
          {drafts.length === 0 ? "No questions yet. Students will only choose a resume and submit." : `${drafts.length} question${drafts.length === 1 ? "" : "s"} · ${drafts.filter((d) => d.active).length} published`}
        </p>
        <button type="button" onClick={() => setShowPreview((v) => !v)} className="btn-ghost btn-xs min-h-[36px] px-3 text-[12.5px] font-bold">{showPreview ? "Hide preview" : "Show preview"}</button>
      </div>
      {listError && <p role="alert" className="text-[12.5px] font-medium text-brand-red-ink">{listError}</p>}

      <ol className="grid gap-3">
        {drafts.map((d, i) => (
          <li key={d.key} className={`rounded-xl border p-3 ${errors[d.key] ? "border-brand-red-ink/50 bg-brand-red-soft/30" : "border-surface-border bg-white"} ${d.active ? "" : "opacity-70"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-pale text-[11px] font-extrabold text-ink-700">{i + 1}</span>
              <select aria-label={`Question ${i + 1} type`} value={d.type} disabled={disabled} onChange={(e) => onChange(drafts.map((x) => (x.key === d.key ? changeDraftType(x, e.target.value as QuestionType) : x)))} className="field-input h-10 w-auto min-w-[140px] py-0 text-[13px]">
                {QUESTION_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <label className="flex min-h-[40px] items-center gap-1.5 text-[12.5px] font-medium text-ink-700">
                <input type="checkbox" className="h-4 w-4 accent-brand-blue" checked={d.required} disabled={disabled} onChange={(e) => update(d.key, { required: e.target.checked })} /> Required
              </label>
              <label className="flex min-h-[40px] items-center gap-1.5 text-[12.5px] font-medium text-ink-700" title="Unpublished questions are hidden from students but kept here">
                <input type="checkbox" className="h-4 w-4 accent-brand-blue" checked={d.active} disabled={disabled} onChange={(e) => update(d.key, { active: e.target.checked })} /> Published
              </label>
              <span className="ml-auto flex gap-1">
                <button type="button" aria-label={`Move question ${i + 1} up`} disabled={disabled || i === 0} onClick={() => onChange(moveDraft(drafts, i, -1))} className="btn-ghost h-10 w-10 justify-center px-0 disabled:opacity-30">↑</button>
                <button type="button" aria-label={`Move question ${i + 1} down`} disabled={disabled || i === drafts.length - 1} onClick={() => onChange(moveDraft(drafts, i, 1))} className="btn-ghost h-10 w-10 justify-center px-0 disabled:opacity-30">↓</button>
                <button type="button" aria-label={`Delete question ${i + 1}`} disabled={disabled} onClick={() => onChange(drafts.filter((x) => x.key !== d.key))} className="btn-ghost h-10 w-10 justify-center px-0 text-brand-red-ink">×</button>
              </span>
            </div>
            <input
              aria-label={`Question ${i + 1} text`} value={d.text} disabled={disabled} maxLength={QUESTION_LIMITS.text + 20}
              onChange={(e) => update(d.key, { text: e.target.value })} placeholder="Write the question students will see" className="field-input mt-2"
            />
            {isChoiceType(d.type) && (
              <div className="mt-2 grid gap-1.5">
                {d.options.map((o, oi) => (
                  <div key={oi} className="flex items-center gap-1.5">
                    <input aria-label={`Question ${i + 1} option ${oi + 1}`} value={o} disabled={disabled} maxLength={QUESTION_LIMITS.optionLength + 10}
                      onChange={(e) => update(d.key, { options: d.options.map((x, xi) => (xi === oi ? e.target.value : x)) })} placeholder={`Option ${oi + 1}`} className="field-input h-10" />
                    <button type="button" aria-label={`Remove option ${oi + 1}`} disabled={disabled || d.options.length <= 2} onClick={() => update(d.key, { options: d.options.filter((_, xi) => xi !== oi) })} className="btn-ghost h-10 w-10 shrink-0 justify-center px-0 disabled:opacity-30">×</button>
                  </div>
                ))}
                <button type="button" disabled={disabled || d.options.length >= QUESTION_LIMITS.optionsMax} onClick={() => update(d.key, { options: [...d.options, ""] })} className="btn-ghost btn-xs min-h-[36px] justify-self-start px-2 text-[12.5px] font-bold text-brand-blue disabled:opacity-40">+ Add option</button>
              </div>
            )}
            {errors[d.key] && <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-brand-red-ink">{errors[d.key]}</p>}
          </li>
        ))}
      </ol>

      <div>
        <button type="button" disabled={disabled || drafts.length >= QUESTION_LIMITS.perInternship} onClick={() => onChange([...drafts, newDraftQuestion()])} className="btn-outline-blue min-h-[44px] px-4 text-[13px] font-bold disabled:opacity-50">+ Add question</button>
      </div>

      {showPreview && (
        <section aria-label="Student preview" className="rounded-xl border border-dashed border-ink-300 bg-surface-soft p-4">
          <p className="mb-3 text-[11.5px] font-extrabold uppercase tracking-wider text-ink-500">Student preview (not saved)</p>
          <ApplicationQuestionsForm questions={previewQuestions} answers={previewAnswers} errors={{}} idPrefix="preview" onChange={(id, v) => setPreviewAnswers((a) => ({ ...a, [id]: v }))} />
        </section>
      )}
    </div>
  );
}
