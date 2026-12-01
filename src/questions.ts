/**
 * Application questions: types, validation and display helpers.
 *
 * The SQL in supabase_manual/migrations/035–036 is the authority. These rules mirror
 * it so a student gets a clear message BEFORE submitting; the database re-validates
 * everything and a client that skips this module is still rejected.
 *
 * Pure module (no React/Supabase).
 */
export type QuestionType = "short_text" | "long_text" | "yes_no" | "single_choice" | "multiple_choice" | "number";

export const QUESTION_TYPES: { id: QuestionType; label: string }[] = [
  { id: "short_text", label: "Short text" },
  { id: "long_text", label: "Long text" },
  { id: "yes_no", label: "Yes / No" },
  { id: "single_choice", label: "Single choice" },
  { id: "multiple_choice", label: "Multiple choice" },
  { id: "number", label: "Number" },
];
export const isQuestionType = (v: unknown): v is QuestionType => QUESTION_TYPES.some((t) => t.id === v);
export const isChoiceType = (t: QuestionType) => t === "single_choice" || t === "multiple_choice";
export const questionTypeLabel = (t: string) => QUESTION_TYPES.find((x) => x.id === t)?.label ?? t;

export const QUESTION_LIMITS = {
  text: 300,
  shortAnswer: 300,
  longAnswer: 3000,
  optionsMin: 2,
  optionsMax: 12,
  optionLength: 100,
  perInternship: 30,
  numberAbs: 1_000_000_000_000,
} as const;

/** A question as a student sees it (from get_internship_application_form). */
export type FormQuestion = {
  id: string;
  type: QuestionType;
  text: string;
  required: boolean;
  options: string[] | null;
};

/** An answer as held in the form and sent to the server. */
export type AnswerValue = string | number | string[] | null;
export type AnswerMap = Record<string, AnswerValue>;

/** One entry of an application's immutable Q&A snapshot. */
export type QaSnapshotItem = {
  questionId: string;
  type: QuestionType;
  text: string;
  required: boolean;
  options: string[] | null;
  answer: AnswerValue;
};

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------

export const isBlankAnswer = (v: AnswerValue | undefined): boolean =>
  v === undefined || v === null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);

/** Returns the normalised answer for sending, or an error message to show the student. */
export function validateAnswer(q: FormQuestion, value: AnswerValue | undefined): { ok: true; value: AnswerValue } | { ok: false; message: string } {
  if (isBlankAnswer(value)) {
    return q.required ? { ok: false, message: "This question is required." } : { ok: true, value: null };
  }
  switch (q.type) {
    case "short_text":
    case "long_text": {
      if (typeof value !== "string") return { ok: false, message: "Enter text." };
      const s = value.trim();
      const max = q.type === "short_text" ? QUESTION_LIMITS.shortAnswer : QUESTION_LIMITS.longAnswer;
      if (s.length > max) return { ok: false, message: `Keep this under ${max} characters (now ${s.length}).` };
      return { ok: true, value: s };
    }
    case "yes_no":
      return value === "yes" || value === "no" ? { ok: true, value } : { ok: false, message: "Choose Yes or No." };
    case "single_choice":
      return typeof value === "string" && !!q.options?.includes(value) ? { ok: true, value } : { ok: false, message: "Choose one of the options." };
    case "multiple_choice": {
      if (!Array.isArray(value)) return { ok: false, message: "Choose from the options." };
      const opts = q.options ?? [];
      if (new Set(value).size !== value.length) return { ok: false, message: "Each option can be chosen once." };
      if (!value.every((v) => typeof v === "string" && opts.includes(v))) return { ok: false, message: "Choose from the options." };
      // Option order, so the stored answer is stable.
      return { ok: true, value: opts.filter((o) => value.includes(o)) };
    }
    case "number": {
      const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : NaN;
      if (!Number.isFinite(n)) return { ok: false, message: "Enter a number." };
      if (Math.abs(n) > QUESTION_LIMITS.numberAbs) return { ok: false, message: "That number is too large." };
      return { ok: true, value: n };
    }
    default:
      return { ok: false, message: "Unsupported question." };
  }
}

/** Validates every question. `errors` is keyed by question id; `answers` holds only valid, non-empty values. */
export function validateAnswers(questions: FormQuestion[], raw: AnswerMap): { errors: Record<string, string>; answers: AnswerMap } {
  const errors: Record<string, string> = {};
  const answers: AnswerMap = {};
  for (const q of questions) {
    const r = validateAnswer(q, raw[q.id]);
    if (!r.ok) errors[q.id] = r.message;
    else if (r.value !== null) answers[q.id] = r.value;
  }
  return { errors, answers };
}

/** Human text for an answer (review screen, admin detail, exports). */
export function formatAnswer(item: Pick<QaSnapshotItem, "type" | "answer">): string {
  const a = item.answer;
  if (a === null || a === undefined) return "";
  if (item.type === "yes_no") return a === "yes" ? "Yes" : a === "no" ? "No" : String(a);
  if (Array.isArray(a)) return a.join("; ");
  return String(a);
}

// ---------------------------------------------------------------------------
// Admin question builder
// ---------------------------------------------------------------------------

export type DraftQuestion = {
  /** Server id once saved; null for a question that has never been saved. */
  id: string | null;
  /** Stable React key for the editing session. */
  key: string;
  type: QuestionType;
  text: string;
  required: boolean;
  options: string[];
  active: boolean;
};

let keyCounter = 0;
export const newDraftKey = () => `q${Date.now().toString(36)}${(keyCounter++).toString(36)}`;

export const newDraftQuestion = (type: QuestionType = "short_text"): DraftQuestion => ({
  id: null, key: newDraftKey(), type, text: "", required: false, options: isChoiceType(type) ? ["", ""] : [], active: true,
});

export function draftFromServer(q: { id: string; type: QuestionType; text: string; required: boolean; options: string[] | null; active: boolean }): DraftQuestion {
  return { id: q.id, key: q.id, type: q.type, text: q.text, required: q.required, options: q.options ?? [], active: q.active };
}

export function changeDraftType(q: DraftQuestion, type: QuestionType): DraftQuestion {
  if (isChoiceType(type)) return { ...q, type, options: q.options.length >= 2 ? q.options : ["", ""] };
  return { ...q, type, options: [] };
}

export function moveDraft<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const to = index + direction;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const copy = list.slice();
  [copy[index], copy[to]] = [copy[to], copy[index]];
  return copy;
}

/** Messages keyed by draft `key`. Empty object = valid. Mirrors admin_replace_internship_questions(). */
export function validateDrafts(drafts: DraftQuestion[]): { errors: Record<string, string>; listError: string | null } {
  const errors: Record<string, string> = {};
  let listError: string | null = null;
  if (drafts.length > QUESTION_LIMITS.perInternship) listError = `At most ${QUESTION_LIMITS.perInternship} questions per internship.`;
  for (const d of drafts) {
    const text = d.text.trim();
    if (!text) errors[d.key] = "Write the question.";
    else if (text.length > QUESTION_LIMITS.text) errors[d.key] = `Keep the question under ${QUESTION_LIMITS.text} characters.`;
    else if (isChoiceType(d.type)) {
      const opts = d.options.map((o) => o.trim());
      if (opts.some((o) => !o)) errors[d.key] = "Fill in or remove the empty options.";
      else if (opts.length < QUESTION_LIMITS.optionsMin) errors[d.key] = `Add at least ${QUESTION_LIMITS.optionsMin} options.`;
      else if (opts.length > QUESTION_LIMITS.optionsMax) errors[d.key] = `At most ${QUESTION_LIMITS.optionsMax} options.`;
      else if (opts.some((o) => o.length > QUESTION_LIMITS.optionLength)) errors[d.key] = `Keep each option under ${QUESTION_LIMITS.optionLength} characters.`;
      else if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) errors[d.key] = "Options must be different from each other.";
    }
  }
  return { errors, listError };
}

/** The payload of admin_replace_internship_questions(): the complete list in display order. */
export function draftsToRpc(drafts: DraftQuestion[]) {
  return drafts.map((d) => ({
    ...(d.id ? { id: d.id } : {}),
    type: d.type,
    text: d.text.trim(),
    required: d.required,
    options: isChoiceType(d.type) ? d.options.map((o) => o.trim()) : null,
    active: d.active,
  }));
}

/** Coerces a server/snapshot Q&A array defensively (it is JSON from the database). */
export function normalizeQa(raw: unknown): QaSnapshotItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const r = x as Record<string, unknown>;
    if (!isQuestionType(r.type)) return [];
    const answer = r.answer;
    return [{
      questionId: String(r.questionId ?? ""),
      type: r.type,
      text: String(r.text ?? ""),
      required: r.required === true,
      options: Array.isArray(r.options) ? r.options.map(String) : null,
      answer: answer === null || answer === undefined ? null
        : Array.isArray(answer) ? answer.map(String)
        : typeof answer === "number" ? answer : String(answer),
    }];
  });
}
