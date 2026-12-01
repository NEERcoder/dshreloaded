/**
 * Resume content model — the single source of truth for a JAVLIN resume.
 *
 * DATABASE OBJECTS THIS FILE ASSUMES (see supabase_manual/001_resume_schema.sql):
 *   public.student_resumes.content  jsonb  — shaped exactly like `ResumeContent`
 *   public.internship_resume_applications.snapshot  jsonb — a frozen copy of it
 *
 * No PDF, no image and no base64 ever lives in this structure: it is plain text
 * the browser renders into a template on demand.
 *
 * Pure module: no React, no Supabase, so scripts/resume-check.mjs can import it.
 */

export const RESUME_LIMITS = {
  title: 80,
  shortText: 160,
  url: 500,
  description: 1200,
  summary: 600,
  skillName: 60,
  skillsPerGroup: 40,
  entriesPerSection: 12,
} as const;

export type TemplateId = "minimal" | "modern";
export const TEMPLATES: { id: TemplateId; name: string; blurb: string }[] = [
  { id: "minimal", name: "Minimal", blurb: "Clean single column. Best for freshers and most internships." },
  { id: "modern", name: "Modern", blurb: "Navy header band with accent colour. Suits business, marketing, design and management." },
];
export const isTemplateId = (v: unknown): v is TemplateId => v === "minimal" || v === "modern";

export type ResumeBasics = {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  portfolioUrl: string;
  headline: string;
  summary: string;
};
export type ResumeEducation = {
  id: string; institution: string; degree: string; branch: string;
  startYear: string; endYear: string; grade: string;
};
export type ResumeExperience = {
  id: string; organisation: string; title: string; employmentType: string;
  startDate: string; endDate: string; current: boolean; description: string;
};
export type ResumeProject = {
  id: string; name: string; description: string; technologies: string; link: string;
};
export type ResumeCertification = {
  id: string; name: string; issuer: string; date: string; credentialUrl: string;
};
export type ResumeAchievement = { id: string; text: string };
export type ResumeSkills = { technical: string[]; soft: string[]; tools: string[] };

export type ResumeContent = {
  version: 1;
  basics: ResumeBasics;
  education: ResumeEducation[];
  experience: ResumeExperience[];
  skills: ResumeSkills;
  projects: ResumeProject[];
  certifications: ResumeCertification[];
  achievements: ResumeAchievement[];
};

export const EMPLOYMENT_TYPES = ["Internship", "Part-time", "Full-time", "Freelance", "Volunteer", "Project"] as const;

export const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);

export const emptyEducation = (): ResumeEducation => ({
  id: newId(), institution: "", degree: "", branch: "", startYear: "", endYear: "", grade: "",
});
export const emptyExperience = (): ResumeExperience => ({
  id: newId(), organisation: "", title: "", employmentType: "Internship",
  startDate: "", endDate: "", current: false, description: "",
});
export const emptyProject = (): ResumeProject => ({ id: newId(), name: "", description: "", technologies: "", link: "" });
export const emptyCertification = (): ResumeCertification => ({
  id: newId(), name: "", issuer: "", date: "", credentialUrl: "",
});
export const emptyAchievement = (): ResumeAchievement => ({ id: newId(), text: "" });

export const emptyResume = (): ResumeContent => ({
  version: 1,
  basics: { fullName: "", email: "", phone: "", location: "", linkedinUrl: "", portfolioUrl: "", headline: "", summary: "" },
  education: [emptyEducation()],
  experience: [],
  skills: { technical: [], soft: [], tools: [] },
  projects: [],
  certifications: [],
  achievements: [],
});

// ---------------------------------------------------------------------------
// URL handling
// ---------------------------------------------------------------------------

/** HTTPS only, no credentials in the URL, no javascript:/data:, a real hostname. */
export function sanitizeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > RESUME_LIMITS.url) return null;
  // Typing "linkedin.com/in/x" is normal; assume https for a bare host.
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    if (!u.hostname.includes(".") || /\s/.test(u.hostname)) return null;
    return u.href;
  } catch {
    return null;
  }
}

export type ExternalProvider = "google_drive" | "google_docs" | "canva" | "other";
export const PROVIDER_LABEL: Record<ExternalProvider, string> = {
  google_drive: "Google Drive",
  google_docs: "Google Docs",
  canva: "Canva",
  other: "Other link",
};
export const isExternalProvider = (v: unknown): v is ExternalProvider =>
  v === "google_drive" || v === "google_docs" || v === "canva" || v === "other";

const hostIs = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/**
 * Checks a pasted link against the provider the student picked. This is SYNTAX
 * ONLY. JAVLIN never fetches the URL (no SSRF surface), so it cannot know whether
 * the file is actually shared — the UI says so.
 */
export function validateExternalResumeUrl(
  provider: ExternalProvider,
  raw: string
): { ok: true; url: string } | { ok: false; message: string } {
  const url = sanitizeHttpsUrl(raw);
  if (!url) return { ok: false, message: "Enter a full https:// link, for example https://drive.google.com/…" };
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  if (provider === "google_drive") {
    if (host !== "drive.google.com") return { ok: false, message: "A Google Drive link starts with https://drive.google.com/" };
    if (!/^\/(file\/d\/|open|drive\/|uc)/.test(u.pathname)) {
      return { ok: false, message: "That does not look like a Drive file link. Use Share → Copy link on the file." };
    }
  } else if (provider === "google_docs") {
    if (host !== "docs.google.com") return { ok: false, message: "A Google Docs link starts with https://docs.google.com/" };
    if (!/^\/document\/d\//.test(u.pathname)) {
      return { ok: false, message: "That does not look like a Google Docs document link." };
    }
  } else if (provider === "canva") {
    if (!(hostIs(host, "canva.com") || host === "canva.link")) {
      return { ok: false, message: "A Canva link starts with https://www.canva.com/ (or canva.link)." };
    }
  }
  return { ok: true, url };
}

/** Best-effort guess so a pasted link can pre-select its provider. */
export function guessProvider(raw: string): ExternalProvider {
  const url = sanitizeHttpsUrl(raw);
  if (!url) return "other";
  const host = new URL(url).hostname.toLowerCase();
  if (host === "drive.google.com") return "google_drive";
  if (host === "docs.google.com") return "google_docs";
  if (hostIs(host, "canva.com") || host === "canva.link") return "canva";
  return "other";
}

// ---------------------------------------------------------------------------
// Normalisation — run before every save and every snapshot
// ---------------------------------------------------------------------------

const clip = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, max) : "";
const optionalUrl = (v: unknown): string => sanitizeHttpsUrl(typeof v === "string" ? v : "") ?? "";
const list = <T,>(v: unknown, map: (x: Record<string, unknown>) => T): T[] =>
  Array.isArray(v)
    ? v.slice(0, RESUME_LIMITS.entriesPerSection).filter((x) => x && typeof x === "object").map((x) => map(x as Record<string, unknown>))
    : [];
const idOf = (x: Record<string, unknown>) => clip(x.id, 16) || newId();
const tags = (v: unknown): string[] => {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of v) {
    const t = clip(raw, RESUME_LIMITS.skillName);
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
    if (out.length >= RESUME_LIMITS.skillsPerGroup) break;
  }
  return out;
};

/** Coerces anything (including stale or tampered JSON) into a safe ResumeContent. */
export function normalizeResume(input: unknown): ResumeContent {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const b = (src.basics && typeof src.basics === "object" ? src.basics : {}) as Record<string, unknown>;
  const s = (src.skills && typeof src.skills === "object" ? src.skills : {}) as Record<string, unknown>;
  return {
    version: 1,
    basics: {
      fullName: clip(b.fullName, RESUME_LIMITS.shortText),
      email: clip(b.email, RESUME_LIMITS.shortText),
      phone: clip(b.phone, 30),
      location: clip(b.location, RESUME_LIMITS.shortText),
      linkedinUrl: optionalUrl(b.linkedinUrl),
      portfolioUrl: optionalUrl(b.portfolioUrl),
      headline: clip(b.headline, RESUME_LIMITS.shortText),
      summary: clip(b.summary, RESUME_LIMITS.summary),
    },
    education: list(src.education, (x) => ({
      id: idOf(x), institution: clip(x.institution, RESUME_LIMITS.shortText), degree: clip(x.degree, RESUME_LIMITS.shortText),
      branch: clip(x.branch, RESUME_LIMITS.shortText), startYear: clip(x.startYear, 4), endYear: clip(x.endYear, 4), grade: clip(x.grade, 30),
    })),
    experience: list(src.experience, (x) => ({
      id: idOf(x), organisation: clip(x.organisation, RESUME_LIMITS.shortText), title: clip(x.title, RESUME_LIMITS.shortText),
      employmentType: clip(x.employmentType, 30), startDate: clip(x.startDate, 20), endDate: clip(x.endDate, 20),
      current: x.current === true, description: clip(x.description, RESUME_LIMITS.description),
    })),
    skills: { technical: tags(s.technical), soft: tags(s.soft), tools: tags(s.tools) },
    projects: list(src.projects, (x) => ({
      id: idOf(x), name: clip(x.name, RESUME_LIMITS.shortText), description: clip(x.description, RESUME_LIMITS.description),
      technologies: clip(x.technologies, RESUME_LIMITS.shortText), link: optionalUrl(x.link),
    })),
    certifications: list(src.certifications, (x) => ({
      id: idOf(x), name: clip(x.name, RESUME_LIMITS.shortText), issuer: clip(x.issuer, RESUME_LIMITS.shortText),
      date: clip(x.date, 20), credentialUrl: optionalUrl(x.credentialUrl),
    })),
    achievements: list(src.achievements, (x) => ({ id: idOf(x), text: clip(x.text, 300) })),
  };
}

/** Drops blank entries so templates and snapshots never carry empty shells. */
export function pruneResume(content: ResumeContent): ResumeContent {
  const r = normalizeResume(content);
  return {
    ...r,
    education: r.education.filter((e) => e.institution || e.degree),
    experience: r.experience.filter((e) => e.organisation || e.title),
    projects: r.projects.filter((p) => p.name),
    certifications: r.certifications.filter((c) => c.name),
    achievements: r.achievements.filter((a) => a.text),
  };
}

/** Problems that should block saving or applying. Empty array = OK. */
export function resumeProblems(content: ResumeContent): string[] {
  const r = pruneResume(content);
  const out: string[] = [];
  if (!r.basics.fullName) out.push("Add your full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.basics.email)) out.push("Add a valid email address.");
  if (!r.education.length) out.push("Add at least one education entry.");
  return out;
}

export function isResumeEmpty(content: ResumeContent): boolean {
  const r = pruneResume(content);
  return !r.basics.fullName && !r.education.length && !r.experience.length && !r.projects.length;
}

/** "2024-06" → "Jun 2024"; anything else is shown as typed. */
export function formatMonth(value: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return value;
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const idx = Number(m[2]) - 1;
  return idx >= 0 && idx < 12 ? `${names[idx]} ${m[1]}` : value;
}

export function dateRange(start: string, end: string, current: boolean): string {
  const a = formatMonth(start);
  const b = current ? "Present" : formatMonth(end);
  return [a, b].filter(Boolean).join(" – ");
}

/** A filename-safe stem for the PDF the browser will offer to save. */
export function pdfFileName(title: string, fullName: string): string {
  const stem = `${fullName || "Resume"} ${title || ""}`.trim().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
  return stem.slice(0, 80) || "Resume";
}
