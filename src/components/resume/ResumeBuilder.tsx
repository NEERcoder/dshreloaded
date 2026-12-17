import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Icon from "../Icon";
import { useAuth } from "../../context/AuthContext";
import { authInput, authLabel, authError } from "../auth/authStyles";
import {
  getColleges,
  getCurrentUserProfile,
  getStudentExperience,
  getStudentSkills,
} from "../../lib/dataAccess";
import {
  createBuilderResume,
  updateBuilderResume,
  type ResumeRecord,
} from "../../lib/resumeAccess";
import {
  EMPLOYMENT_TYPES,
  RESUME_LIMITS,
  TEMPLATES,
  emptyAchievement,
  emptyCertification,
  emptyEducation,
  emptyExperience,
  emptyProject,
  emptyResume,
  isResumeEmpty,
  normalizeResume,
  resumeProblems,
  type ResumeContent,
  type TemplateId,
} from "../../lib/resume/schema";
import { printResume } from "../../lib/resume/print";
import { ResumeSheet } from "./ResumeTemplates";
import TagInput from "./TagInput";

type StepId = "basics" | "education" | "experience" | "projects" | "skills" | "extras";
const STEPS: { id: StepId; label: string }[] = [
  { id: "basics", label: "Basics" },
  { id: "education", label: "Education" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "skills", label: "Skills" },
  { id: "extras", label: "Certs & awards" },
];

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={authLabel}>{label}</label>
      {children}
      {hint && <p className="mt-1 text-[11.5px] text-ink-500">{hint}</p>}
    </div>
  );
}

function EntryCard({ title, onRemove, children }: { title: string; onRemove: () => void; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-surface-border bg-surface-soft/60 p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[13px] font-bold text-ink-900">{title || "New entry"}</p>
        <button type="button" onClick={onRemove} className="btn-ghost btn-xs min-h-[36px] shrink-0 px-2.5 text-[12px] font-bold text-brand-red-ink">
          Remove
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function AddButton({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="btn-outline-blue min-h-[44px] w-full justify-center text-[13px] font-bold disabled:opacity-50 sm:w-auto">
      + {label}
    </button>
  );
}

const textarea = `${authInput} h-auto min-h-[88px] py-2 leading-snug sm:h-auto`;

export type ResumeBuilderProps = {
  /** An existing builder resume to edit, or null/undefined to start a new one. */
  initial?: ResumeRecord | null;
  onSaved: (saved: ResumeRecord) => void;
  onCancel: () => void;
};

/**
 * The JAVLIN Resume Builder. The structured `content` object is the source of
 * truth; the preview and the PDF are both rendered from it.
 */
export default function ResumeBuilder({ initial, onSaved, onCancel }: ResumeBuilderProps) {
  const { user } = useAuth();
  const [title, setTitle] = useState(initial?.title ?? "General Resume");
  const [template, setTemplate] = useState<TemplateId>(initial?.template ?? "minimal");
  const [content, setContent] = useState<ResumeContent>(() => (initial?.content ? normalizeResume(initial.content) : emptyResume()));
  const [step, setStep] = useState<StepId>("basics");
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [profilePhone, setProfilePhone] = useState<string | null>(null);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const prefilled = useRef(false);

  const patch = (fn: (c: ResumeContent) => ResumeContent) => {
    setContent((c) => fn(c));
    setDirty(true);
  };
  const setBasic = (key: keyof ResumeContent["basics"], value: string) =>
    patch((c) => ({ ...c, basics: { ...c.basics, [key]: value } }));

  // Reuse what JAVLIN already knows. Nothing private is copied silently: name,
  // college, course and graduation year are on the student's own profile; the
  // phone number is private there, so it is offered, not inserted.
  useEffect(() => {
    if (initial || prefilled.current || !user) return;
    prefilled.current = true;
    let cancelled = false;
    (async () => {
      try {
        const [profileRes, collegesRes] = await Promise.all([getCurrentUserProfile(), getColleges()]);
        if (cancelled) return;
        const p = profileRes.data;
        const collegeName = p ? collegesRes.data.find((c) => c.id === p.collegeId)?.name ?? "" : "";
        if (p?.phone) setProfilePhone(p.phone);
        setContent((c) => {
          const next = normalizeResume(c);
          if (!next.basics.fullName && p?.fullName) next.basics.fullName = p.fullName;
          if (!next.basics.email && user.email) next.basics.email = user.email;
          if (p && next.education.length === 1 && !next.education[0].institution) {
            next.education[0] = {
              ...next.education[0],
              institution: collegeName,
              branch: p.course || "",
              endYear: p.graduationYear ? String(p.graduationYear) : "",
            };
          }
          return next;
        });
      } catch (error) {
        if (!cancelled) setMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not load your profile details." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initial, user]);

  async function importFromProfile() {
    if (!user) return;
    setImportNote(null);
    let skills: Awaited<ReturnType<typeof getStudentSkills>>;
    let experience: Awaited<ReturnType<typeof getStudentExperience>>;
    try {
      [skills, experience] = await Promise.all([getStudentSkills(user.id), getStudentExperience(user.id)]);
    } catch (error) {
      setImportNote(error instanceof Error ? error.message : "Could not import profile details.");
      return;
    }
    if (skills.error && experience.error) {
      setImportNote("Your JAVLIN profile has no skills or experience to import yet.");
      return;
    }
    let addedSkills = 0;
    let addedExp = 0;
    patch((c) => {
      const next = normalizeResume(c);
      const have = new Set(next.skills.technical.map((s) => s.toLowerCase()));
      for (const s of skills.data) {
        if (!have.has(s.name.toLowerCase()) && next.skills.technical.length < RESUME_LIMITS.skillsPerGroup) {
          next.skills.technical.push(s.name);
          have.add(s.name.toLowerCase());
          addedSkills++;
        }
      }
      for (const x of experience.data) {
        if (next.experience.length >= RESUME_LIMITS.entriesPerSection) break;
        if (next.experience.some((e) => e.title === x.role && e.organisation === x.organization)) continue;
        next.experience.push({
          ...emptyExperience(), title: x.role, organisation: x.organization, current: x.isCurrent,
          description: x.description,
        });
        addedExp++;
      }
      return next;
    });
    setImportNote(
      addedSkills + addedExp
        ? `Imported ${addedSkills} skill${addedSkills === 1 ? "" : "s"} and ${addedExp} experience entr${addedExp === 1 ? "y" : "ies"}. Review dates and wording.`
        : "Nothing new to import from your profile."
    );
  }

  const problems = useMemo(() => resumeProblems(content), [content]);
  const empty = isResumeEmpty(content);

  async function save() {
    if (saving) return;
    setMessage(null);
    if (problems.length) {
      setMessage({ tone: "error", text: problems[0] });
      return;
    }
    setSaving(true);
    try {
      const input = { title, template, content };
      const res = initial ? await updateBuilderResume(initial.id, input) : await createBuilderResume(input);
      if (res.error || !res.data) {
        setMessage({ tone: "error", text: res.error ?? "Could not save." });
        return;
      }
      setDirty(false);
      onSaved(res.data);
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not save this resume." });
    } finally {
      setSaving(false);
    }
  }

  async function download() {
    setMessage(null);
    try {
      await printResume(content, template, title);
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Could not open the PDF view." });
    }
  }

  // Warn before a refresh or tab close throws away unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const b = content.basics;
  const atLimit = (n: number) => n >= RESUME_LIMITS.entriesPerSection;

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="rs-title" className={authLabel}>Resume name</label>
          <input
            id="rs-title"
            value={title}
            maxLength={RESUME_LIMITS.title}
            onChange={(e) => { setTitle(e.target.value); setDirty(true); }}
            placeholder="e.g. Marketing Resume"
            className={authInput}
          />
        </div>
        <div role="radiogroup" aria-label="Template" className="flex gap-1.5">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={template === t.id}
              title={t.blurb}
              onClick={() => { setTemplate(t.id); setDirty(true); }}
              className={`min-h-[44px] rounded-lg border px-3.5 text-[13px] font-bold transition-colors sm:min-h-[40px] ${
                template === t.id
                  ? "border-brand-blue bg-brand-blue-soft text-brand-blue-dark"
                  : "border-surface-border bg-white text-ink-700 hover:border-ink-300"
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1.5 text-[12px] text-ink-500">{TEMPLATES.find((t) => t.id === template)?.blurb}</p>

      {/* Mobile: edit / preview switch */}
      <div role="tablist" aria-label="View" className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-surface-pale p-1 lg:hidden">
        {(["edit", "preview"] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={mobileView === v}
            type="button"
            onClick={() => setMobileView(v)}
            className={`min-h-[40px] rounded-lg text-[13px] font-bold capitalize ${mobileView === v ? "bg-white text-brand-blue shadow-soft" : "text-ink-600"}`}
          >
            {v}
          </button>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        {/* Form */}
        <div className={`${mobileView === "preview" ? "hidden lg:block" : ""} min-w-0`}>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Resume sections">
            {STEPS.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={step === s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`min-h-[40px] rounded-full px-3.5 text-[13px] font-bold transition-colors ${
                  step === s.id ? "bg-brand-navy text-white" : "bg-white text-ink-700 ring-1 ring-surface-border hover:ring-ink-300"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="card mt-3 p-4 sm:p-5">
            {step === "basics" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="rs-name" label="Full name">
                  <input id="rs-name" className={authInput} value={b.fullName} maxLength={RESUME_LIMITS.shortText} onChange={(e) => setBasic("fullName", e.target.value)} autoComplete="name" />
                </Field>
                <Field id="rs-email" label="Email">
                  <input id="rs-email" type="email" inputMode="email" className={authInput} value={b.email} maxLength={RESUME_LIMITS.shortText} onChange={(e) => setBasic("email", e.target.value)} autoComplete="email" />
                </Field>
                <Field
                  id="rs-phone"
                  label="Phone (optional)"
                  hint="Anyone you share this resume with can see it."
                >
                  <input id="rs-phone" type="tel" inputMode="tel" className={authInput} value={b.phone} maxLength={30} onChange={(e) => setBasic("phone", e.target.value)} autoComplete="tel" />
                  {profilePhone && !b.phone && (
                    <button type="button" onClick={() => setBasic("phone", profilePhone)} className="mt-1 text-[12px] font-bold text-brand-blue hover:underline">
                      Use the phone number from my JAVLIN profile
                    </button>
                  )}
                </Field>
                <Field id="rs-loc" label="City / location">
                  <input id="rs-loc" className={authInput} value={b.location} maxLength={RESUME_LIMITS.shortText} onChange={(e) => setBasic("location", e.target.value)} placeholder="Delhi, India" autoComplete="address-level2" />
                </Field>
                <Field id="rs-li" label="LinkedIn URL (optional)">
                  <input id="rs-li" inputMode="url" className={authInput} value={b.linkedinUrl} onChange={(e) => setBasic("linkedinUrl", e.target.value)} placeholder="linkedin.com/in/your-name" />
                </Field>
                <Field id="rs-po" label="Portfolio URL (optional)">
                  <input id="rs-po" inputMode="url" className={authInput} value={b.portfolioUrl} onChange={(e) => setBasic("portfolioUrl", e.target.value)} placeholder="yourname.com" />
                </Field>
                <div className="sm:col-span-2">
                  <Field id="rs-head" label="Headline (optional)" hint="One line, for example “B.Sc. Botany student interested in plant biotechnology”.">
                    <input id="rs-head" className={authInput} value={b.headline} maxLength={RESUME_LIMITS.shortText} onChange={(e) => setBasic("headline", e.target.value)} />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field id="rs-sum" label="Summary (optional)" hint={`${b.summary.length}/${RESUME_LIMITS.summary}`}>
                    <textarea id="rs-sum" className={textarea} value={b.summary} maxLength={RESUME_LIMITS.summary} onChange={(e) => setBasic("summary", e.target.value)} />
                  </Field>
                </div>
              </div>
            )}

            {step === "education" && (
              <div className="grid gap-3">
                {content.education.map((e, i) => (
                  <EntryCard key={e.id} title={e.institution} onRemove={() => patch((c) => ({ ...c, education: c.education.filter((x) => x.id !== e.id) }))}>
                    {([
                      ["institution", "College / university", "sm:col-span-2"],
                      ["degree", "Degree", ""],
                      ["branch", "Course / branch", ""],
                      ["startYear", "Start year", ""],
                      ["endYear", "Graduation year", ""],
                      ["grade", "CGPA / percentage", ""],
                    ] as const).map(([key, label, span]) => (
                      <div key={key} className={span}>
                        <Field id={`ed-${i}-${key}`} label={label}>
                          <input
                            id={`ed-${i}-${key}`}
                            className={authInput}
                            value={e[key]}
                            inputMode={key === "startYear" || key === "endYear" ? "numeric" : undefined}
                            maxLength={key === "startYear" || key === "endYear" ? 4 : key === "grade" ? 30 : RESUME_LIMITS.shortText}
                            onChange={(ev) => patch((c) => ({ ...c, education: c.education.map((x) => (x.id === e.id ? { ...x, [key]: ev.target.value } : x)) }))}
                          />
                        </Field>
                      </div>
                    ))}
                  </EntryCard>
                ))}
                <AddButton label="Add education" disabled={atLimit(content.education.length)} onClick={() => patch((c) => ({ ...c, education: [...c.education, emptyEducation()] }))} />
              </div>
            )}

            {step === "experience" && (
              <div className="grid gap-3">
                <p className="text-[13px] text-ink-600">Optional. Skip this if you have not worked yet — projects and skills carry a fresher resume.</p>
                {content.experience.map((x, i) => {
                  const set = (patchObj: Partial<typeof x>) => patch((c) => ({ ...c, experience: c.experience.map((y) => (y.id === x.id ? { ...y, ...patchObj } : y)) }));
                  return (
                    <EntryCard key={x.id} title={[x.title, x.organisation].filter(Boolean).join(" · ")} onRemove={() => patch((c) => ({ ...c, experience: c.experience.filter((y) => y.id !== x.id) }))}>
                      <Field id={`ex-${i}-org`} label="Organisation">
                        <input id={`ex-${i}-org`} className={authInput} value={x.organisation} maxLength={RESUME_LIMITS.shortText} onChange={(e) => set({ organisation: e.target.value })} />
                      </Field>
                      <Field id={`ex-${i}-title`} label="Job / internship title">
                        <input id={`ex-${i}-title`} className={authInput} value={x.title} maxLength={RESUME_LIMITS.shortText} onChange={(e) => set({ title: e.target.value })} />
                      </Field>
                      <Field id={`ex-${i}-type`} label="Employment type">
                        <select id={`ex-${i}-type`} className={authInput} value={x.employmentType} onChange={(e) => set({ employmentType: e.target.value })}>
                          {EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
                          {x.employmentType && !(EMPLOYMENT_TYPES as readonly string[]).includes(x.employmentType) && <option>{x.employmentType}</option>}
                        </select>
                      </Field>
                      <div className="grid grid-cols-2 gap-3">
                        <Field id={`ex-${i}-start`} label="Start">
                          <input id={`ex-${i}-start`} type="month" className={authInput} value={x.startDate} onChange={(e) => set({ startDate: e.target.value })} />
                        </Field>
                        <Field id={`ex-${i}-end`} label="End">
                          <input id={`ex-${i}-end`} type="month" className={authInput} value={x.current ? "" : x.endDate} disabled={x.current} onChange={(e) => set({ endDate: e.target.value })} />
                        </Field>
                      </div>
                      <label className="flex min-h-[44px] items-center gap-2 text-[13px] font-medium text-ink-700 sm:col-span-2">
                        <input type="checkbox" className="h-4 w-4 accent-brand-blue" checked={x.current} onChange={(e) => set({ current: e.target.checked })} />
                        I currently work here
                      </label>
                      <div className="sm:col-span-2">
                        <Field id={`ex-${i}-desc`} label="What you did" hint="Start lines with “- ” for bullet points.">
                          <textarea id={`ex-${i}-desc`} className={textarea} value={x.description} maxLength={RESUME_LIMITS.description} onChange={(e) => set({ description: e.target.value })} />
                        </Field>
                      </div>
                    </EntryCard>
                  );
                })}
                <div className="flex flex-wrap items-center gap-2">
                  <AddButton label="Add experience" disabled={atLimit(content.experience.length)} onClick={() => patch((c) => ({ ...c, experience: [...c.experience, emptyExperience()] }))} />
                  <button type="button" onClick={importFromProfile} className="btn-ghost min-h-[44px] text-[13px] font-bold">
                    Import from my JAVLIN profile
                  </button>
                </div>
                {importNote && <p className="text-[12.5px] text-ink-600" role="status">{importNote}</p>}
              </div>
            )}

            {step === "projects" && (
              <div className="grid gap-3">
                <p className="text-[13px] text-ink-600">Optional. Class projects, research, club work and personal builds all count.</p>
                {content.projects.map((p, i) => {
                  const set = (patchObj: Partial<typeof p>) => patch((c) => ({ ...c, projects: c.projects.map((y) => (y.id === p.id ? { ...y, ...patchObj } : y)) }));
                  return (
                    <EntryCard key={p.id} title={p.name} onRemove={() => patch((c) => ({ ...c, projects: c.projects.filter((y) => y.id !== p.id) }))}>
                      <Field id={`pr-${i}-name`} label="Project name">
                        <input id={`pr-${i}-name`} className={authInput} value={p.name} maxLength={RESUME_LIMITS.shortText} onChange={(e) => set({ name: e.target.value })} />
                      </Field>
                      <Field id={`pr-${i}-link`} label="Project link (optional)">
                        <input id={`pr-${i}-link`} inputMode="url" className={authInput} value={p.link} onChange={(e) => set({ link: e.target.value })} placeholder="github.com/you/project" />
                      </Field>
                      <div className="sm:col-span-2">
                        <Field id={`pr-${i}-tech`} label="Technologies or skills used">
                          <input id={`pr-${i}-tech`} className={authInput} value={p.technologies} maxLength={RESUME_LIMITS.shortText} onChange={(e) => set({ technologies: e.target.value })} placeholder="Python, PCR, Excel" />
                        </Field>
                      </div>
                      <div className="sm:col-span-2">
                        <Field id={`pr-${i}-desc`} label="Description">
                          <textarea id={`pr-${i}-desc`} className={textarea} value={p.description} maxLength={RESUME_LIMITS.description} onChange={(e) => set({ description: e.target.value })} />
                        </Field>
                      </div>
                    </EntryCard>
                  );
                })}
                <AddButton label="Add project" disabled={atLimit(content.projects.length)} onClick={() => patch((c) => ({ ...c, projects: [...c.projects, emptyProject()] }))} />
              </div>
            )}

            {step === "skills" && (
              <div className="grid gap-4">
                <TagInput id="sk-tech" label="Technical skills" values={content.skills.technical} onChange={(v) => patch((c) => ({ ...c, skills: { ...c.skills, technical: v } }))} placeholder="Type a skill and press Enter" />
                <TagInput id="sk-tools" label="Tools & software" values={content.skills.tools} onChange={(v) => patch((c) => ({ ...c, skills: { ...c.skills, tools: v } }))} placeholder="Excel, Canva, SPSS…" />
                <TagInput id="sk-soft" label="Soft skills" values={content.skills.soft} onChange={(v) => patch((c) => ({ ...c, skills: { ...c.skills, soft: v } }))} placeholder="Communication, teamwork…" />
                <div>
                  <button type="button" onClick={importFromProfile} className="btn-ghost min-h-[44px] text-[13px] font-bold">
                    Import skills from my JAVLIN profile
                  </button>
                  {importNote && <p className="mt-1 text-[12.5px] text-ink-600" role="status">{importNote}</p>}
                </div>
              </div>
            )}

            {step === "extras" && (
              <div className="grid gap-5">
                <div className="grid gap-3">
                  <h3 className="text-[13px] font-extrabold uppercase tracking-wider text-ink-500">Certifications <span className="font-semibold normal-case tracking-normal">(optional)</span></h3>
                  {content.certifications.map((cert, i) => {
                    const set = (patchObj: Partial<typeof cert>) => patch((c) => ({ ...c, certifications: c.certifications.map((y) => (y.id === cert.id ? { ...y, ...patchObj } : y)) }));
                    return (
                      <EntryCard key={cert.id} title={cert.name} onRemove={() => patch((c) => ({ ...c, certifications: c.certifications.filter((y) => y.id !== cert.id) }))}>
                        <Field id={`ce-${i}-name`} label="Certification name">
                          <input id={`ce-${i}-name`} className={authInput} value={cert.name} maxLength={RESUME_LIMITS.shortText} onChange={(e) => set({ name: e.target.value })} />
                        </Field>
                        <Field id={`ce-${i}-iss`} label="Issuing organisation">
                          <input id={`ce-${i}-iss`} className={authInput} value={cert.issuer} maxLength={RESUME_LIMITS.shortText} onChange={(e) => set({ issuer: e.target.value })} />
                        </Field>
                        <Field id={`ce-${i}-date`} label="Date">
                          <input id={`ce-${i}-date`} type="month" className={authInput} value={cert.date} onChange={(e) => set({ date: e.target.value })} />
                        </Field>
                        <Field id={`ce-${i}-url`} label="Credential URL (optional)">
                          <input id={`ce-${i}-url`} inputMode="url" className={authInput} value={cert.credentialUrl} onChange={(e) => set({ credentialUrl: e.target.value })} />
                        </Field>
                      </EntryCard>
                    );
                  })}
                  <AddButton label="Add certification" disabled={atLimit(content.certifications.length)} onClick={() => patch((c) => ({ ...c, certifications: [...c.certifications, emptyCertification()] }))} />
                </div>
                <div className="grid gap-3">
                  <h3 className="text-[13px] font-extrabold uppercase tracking-wider text-ink-500">Achievements <span className="font-semibold normal-case tracking-normal">(optional)</span></h3>
                  <p className="-mt-1 text-[12.5px] text-ink-600">Awards, competitions, rankings — one line each.</p>
                  {content.achievements.map((a, i) => (
                    <div key={a.id} className="flex items-start gap-2">
                      <input
                        aria-label={`Achievement ${i + 1}`}
                        className={authInput}
                        value={a.text}
                        maxLength={300}
                        onChange={(e) => patch((c) => ({ ...c, achievements: c.achievements.map((y) => (y.id === a.id ? { ...y, text: e.target.value } : y)) }))}
                        placeholder="Winner, inter-college quiz 2025"
                      />
                      <button type="button" aria-label="Remove achievement" onClick={() => patch((c) => ({ ...c, achievements: c.achievements.filter((y) => y.id !== a.id) }))} className="btn-ghost h-11 w-11 shrink-0 justify-center px-0 text-brand-red-ink sm:h-10 sm:w-10">×</button>
                    </div>
                  ))}
                  <AddButton label="Add achievement" disabled={atLimit(content.achievements.length)} onClick={() => patch((c) => ({ ...c, achievements: [...c.achievements, emptyAchievement()] }))} />
                </div>
              </div>
            )}
          </div>

          {/* Step footer */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <button type="button" disabled={step === STEPS[0].id} onClick={() => setStep(STEPS[Math.max(0, STEPS.findIndex((s) => s.id === step) - 1)].id)} className="btn-ghost min-h-[44px] text-[13px] font-bold disabled:opacity-40">
              <Icon name="arrow-left" className="h-4 w-4" /> Back
            </button>
            <button type="button" disabled={step === STEPS[STEPS.length - 1].id} onClick={() => setStep(STEPS[Math.min(STEPS.length - 1, STEPS.findIndex((s) => s.id === step) + 1)].id)} className="btn-outline-blue min-h-[44px] text-[13px] font-bold disabled:opacity-40">
              Next
            </button>
          </div>
        </div>

        {/* Preview */}
        <div className={`${mobileView === "edit" ? "hidden lg:block" : ""} min-w-0 lg:sticky lg:top-24`}>
          <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-pale p-2 sm:p-3">
            <ResumeSheet content={content} template={template} />
          </div>
          <p className="mt-2 text-[11.5px] text-ink-500">Live preview. The PDF splits long resumes across A4 pages for you.</p>
        </div>
      </div>

      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`mt-4 ${message.tone === "error" ? authError : "rounded-lg bg-brand-blue-pale px-3 py-2 text-[13px] font-medium text-brand-blue-dark"}`}>
          {message.text}
        </p>
      )}

      {/* Actions */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-surface-border bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <button type="button" onClick={onCancel} className="btn-ghost min-h-[44px] text-[13px] font-bold">Cancel</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={download} disabled={empty} className="btn-outline-blue min-h-[44px] text-[13px] font-bold disabled:opacity-50">
            Download PDF
          </button>
          <button type="button" onClick={save} disabled={saving} className="btn-primary min-h-[44px] text-[13px] font-bold disabled:opacity-60">
            {saving ? "Saving…" : initial ? "Save changes" : "Save resume"}
          </button>
        </div>
      </div>
    </div>
  );
}
