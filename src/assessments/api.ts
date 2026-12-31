import { supabase } from "../lib/supabase";

export const labels = {
  single: "Multiple choice",
  multi: "Multiple correct",
  boolean: "True or false",
  blank: "Fill in the blank",
  short: "Short answer",
  essay: "Descriptive answer",
  video: "Recorded answer",
};
export type Kind = keyof typeof labels;
export type Question = {
  id: string;
  text: string;
  type: Kind;
  options: string[];
  key: string;
  explanation: string;
  points: number;
  penalty: number;
  seconds: number;
  image?: string;
};
export function emptyQuestion(type: Kind = "single"): Question {
  return {
    id: crypto.randomUUID(),
    text: "",
    type,
    options: type === "boolean" ? ["True", "False"] : ["", "", "", ""],
    key: "",
    explanation: "",
    points: 1,
    penalty: 0,
    seconds: type === "video" ? 33 : 0,
  };
}
export const settings = {
  instructions: "",
  photos: 5,
  audio: 10,
  extra: 3,
  invite: false,
  shuffle: true,
  mix: true,
  auto: false,
  scores: true,
  solutions: false,
  ranking: false,
  rule: "manual",
  cutoff: 0,
};
export type Paper = {
  id?: string;
  title: string;
  opportunity: string;
  kind: "quiz" | "interview";
  opens: string;
  closes: string;
  duration: number;
  round_id?: string;
  published: boolean;
  released?: boolean;
  settings: typeof settings;
  questions: Question[];
};
export type Listed = Paper & {
  id: string;
  count: number;
  active: number;
  attempts: number;
  started?: string;
  deadline?: string;
  submitted?: string;
  owner: string;
};
export type Live = Listed & {
  now: string;
  attempt?: string;
  missingMedia?: boolean;
  current: string;
  sequence: string[];
  switched: string;
  spent: Record<string, number>;
  answers: Record<string, string>;
  rev: number;
  strikes: number;
  flags: string[];
  otherDevice?: boolean;
  message?: string;
  reason?: string;
  decision?: string;
  score?: number;
  maximum?: number;
  appeal?: string;
  resolution?: string;
  solutions?: Question[];
  ranking?: { rank: number; score: number; mine: boolean }[];
  files: string[];
  saved?: string;
};
export type Review = {
  id: string;
  student: string;
  name: string;
  started: string;
  deadline: string;
  submitted?: string;
  incidents: number;
  appealed: boolean;
  strikes: number;
  reason?: string;
  application?: string;
  score?: number;
  marks: Record<string, number>;
  answers: Record<string, string>;
  events: { type: string; at: string }[];
  media: string[];
  notes: string;
  decision: string;
  appeal?: string;
  resolution?: string;
};
export type Target = {
  id: string;
  title: string;
  category: string;
  rounds: { id: string; title: string }[];
};
export const stamp = (v: string) =>
  new Date(v).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export const needsStorage = (s: Paper) =>
  s.kind === "interview" ||
  s.settings.photos + s.settings.extra + s.settings.audio > 0;
export const isChoice = (q: Question) =>
  ["single", "multi", "boolean"].includes(q.type);
export const answerText = (q: Question, v: string) =>
  v && isChoice(q)
    ? v
        .split(",")
        .map((i) => q.options[Number(i)])
        .join(", ")
    : v || "N/A";
export function choose(q: Question, value: string, i: string) {
  if (q.type !== "multi") return i;
  const ids = new Set((value || "").split(",").filter(Boolean));
  if (ids.has(i)) ids.delete(i);
  else ids.add(i);
  return [...ids].sort().join(",");
}
export function device() {
  let v = localStorage.getItem("javlin.exam.browser");
  if (!v) {
    v = crypto.randomUUID();
    localStorage.setItem("javlin.exam.browser", v);
  }
  return v;
}
export async function rpc<T>(
  op: string,
  data: object = {},
  admin = false,
): Promise<T> {
  if (!supabase) throw Error("Sign in to JAVLIN first.");
  const { data: result, error } = await supabase.rpc(
    admin ? "assessment_admin" : "assessment_student",
    { p_op: op, p_data: data },
  );
  if (error) throw Error(error.message);
  return result;
}
export async function media(
  action: string,
  attempt = "",
  slot = "",
  blob?: Blob,
) {
  if (!supabase) throw Error("Sign in first");
  const body = new FormData();
  for (const [k, v] of Object.entries({
    action,
    attempt,
    slot,
    device: device(),
  }))
    body.append(k, v);
  if (blob) body.append("file", blob);
  const { data, error, response } = await supabase.functions.invoke(
    "assessment-media",
    { body },
  );
  if (error || data?.error) {
    let message = data?.error;
    // FunctionsHttpError carries the response body in `context`; use the
    // server's safe, actionable message instead of masking every 4xx/5xx.
    if (!message && error && typeof error === "object" && "context" in error) {
      const context = error.context;
      if (context instanceof Response) {
        try {
          const payload = await context.clone().json();
          if (typeof payload?.error === "string") message = payload.error;
        } catch {
          // Keep the generic fallback for non-JSON network/proxy failures.
        }
      }
    }
    throw Error(message || "Media service unavailable. Please retry.");
  }
  if (action === "view" && data instanceof Blob)
    return data.slice(
      0,
      data.size,
      response?.headers.get("x-media-type") || data.type,
    );
  return data;
}
export async function admin<T>(op: string, data: object = {}) {
  return rpc<T>(op, data, true);
}
export const explain = (err: unknown) =>
  err instanceof Error ? err.message : "Unable to complete this action.";

// Keep cancellation scoped to the read. Never replay an assessment mutation.
export async function readRoster(
  criteria: {id: string | undefined; offset: number; search: string},
  signal: AbortSignal,
): Promise<Review[]> {
  if (!supabase) throw Error("Sign in first");
  const {data,error} = await supabase.rpc("assessment_admin", {p_op:"roster",p_data:criteria})
    .abortSignal(signal);
  if (error || !Array.isArray(data)) throw Error("Could not load attempts");
  return data;
}
