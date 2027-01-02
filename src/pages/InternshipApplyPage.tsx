import { cue } from "../lib/feedback";
import { useCallback, useEffect, useRef, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import ResumeModal from "../components/resume/ResumeModal";
import { ResumeSheet } from "../components/resume/ResumeTemplates";
import { DefaultBadge, resumeTypeLabel } from "../components/resume/ResumeDescriptor";
import ApplicationQuestionsForm from "../components/applications/ApplicationQuestionsForm";
import StatusBadge from "../components/applications/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { Link, useLocation } from "../lib/router";
import { sanitizeExternalUrl } from "../lib/urlSafety";
import { getColleges, getCurrentUserProfile } from "../lib/dataAccess";
import { listMyResumes, pickDefaultResume, type ResumeRecord } from "../lib/resumeAccess";
import { getApplicationForm, submitApplication, type ApplicationForm, type SubmitResult } from "../lib/applicationAccess";
import { formatAnswer, validateAnswers, type AnswerMap, type AnswerValue } from "../lib/applications/questions";

type Step = "resume" | "questions" | "review" | "done";
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const newRequestId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "00000000-0000-4000-8000-" + Date.now().toString(16).padStart(12, "0").slice(-12));

/**
 * /apply/<internshipId> — the JAVLIN application workflow. Reached ONLY for internships an
 * admin set to "Apply with JAVLIN" (the Apply Now button routes here; external-mode
 * internships never do, and the database refuses them anyway).
 *
 * Nothing here is an application until the final Submit succeeds: choosing a resume or
 * opening this page records nothing.
 */
export default function InternshipApplyPage({ internshipId }: { internshipId: string }) {
  const { user, loading: authLoading } = useAuth();
  const { path } = useLocation();

  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<ApplicationForm | null>(null);
  const [loadError, setLoadError] = useState<{ message: string; code?: string; setupMissing: boolean } | null>(null);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>("resume");
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    const invalid = document.querySelector<HTMLElement>('section[aria-label="Application questions"] [aria-invalid="true"]');
    if (!invalid) document.querySelector<HTMLElement>("[data-step-heading]")?.focus();
  }, [step]);
  function focusProblem() {
    requestAnimationFrame(() => {
      const field = document.querySelector<HTMLElement>('section[aria-label="Application questions"] [aria-invalid="true"]');
      (field?.querySelector("input") ?? field)?.focus();
    });
  }
  const [preview, setPreview] = useState<ResumeRecord | null>(null);
  const [profile, setProfile] = useState<{ name: string; college: string; course: string; year: number | null; phone: string | null } | null>(null);
  const [sharePhone, setSharePhone] = useState(false);
  const permission=useRef<HTMLInputElement>(null);
  const [missingConsent,setMissingConsent]=useState(false);
  useEffect(()=>{setMissingConsent(false);},[step]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  // One id per attempt, reused on every retry: a lost response or a double click returns the
  // application the first call created instead of making a second one.
  const requestId = useRef<string>(newRequestId());
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [f, r, p, c] = await Promise.all([getApplicationForm(internshipId), listMyResumes(), getCurrentUserProfile(), getColleges()]);
      if (f.error || !f.data) {
        setLoadError({ message: f.error ?? "This internship is not available.", code: f.code, setupMissing: f.setupMissing });
        return;
      }
      if (r.error) {
        setLoadError({ message: r.error, setupMissing: r.setupMissing });
        return;
      }
      if (p.error) {
        setLoadError({ message: p.error, setupMissing: false });
        return;
      }
      if (c.error) {
        setLoadError({ message: c.error, setupMissing: false });
        return;
      }
      setForm(f.data);
      setResumes(r.data);
      setResumeId((cur) => cur ?? pickDefaultResume(r.data)?.id ?? null);
      if (p.data) {
        setProfile({
          name: p.data.fullName, course: p.data.course, year: p.data.graduationYear || null,
          college: c.data.find((x) => x.id === p.data!.collegeId)?.name ?? "",
          phone: (p.data as { phone?: string | null }).phone ?? null,
        });
      }
    } catch (error) {
      setLoadError({
        message: error instanceof Error ? error.message : "Could not load this application. Please try again.",
        setupMissing: false,
      });
    } finally {
      setLoading(false);
    }
  }, [internshipId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { setLoading(false); return; }
    void load();
  }, [authLoading, user, load]);

  const selected = resumes.find((r) => r.id === resumeId) ?? null;
  const questions = form?.questions ?? [];
  const setAnswer = (id: string, v: AnswerValue) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setErrors((e) => { if (!e[id]) return e; const n = { ...e }; delete n[id]; return n; });
  };

  const shell = (body: React.ReactNode) => (
    <PageShell title={`Apply${form ? ` · ${form.internship.title}` : ""} | JAVLIN`} description="Apply to this internship with JAVLIN." backgroundPreset="opportunities">
      <div className="container-px mx-auto max-w-[46rem] py-5 sm:py-8">
        <Link href={`/opportunities/${internshipId}`} className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-brand-blue hover:underline">
          <Icon name="arrow-left" className="h-4 w-4" /> Internship details
        </Link>
        {body}
      </div>
    </PageShell>
  );

  if (authLoading || loading) return shell(<div className="mt-6 h-48 rounded-2xl bg-surface-pale" role="status"><span className="sr-only">Loading application…</span></div>);

  if (!user) {
    return shell(
      <div className="card mt-6 p-6 text-center">
        <h1 className="text-xl font-extrabold text-ink-900">Sign in to apply</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-ink-600">Applications through JAVLIN are saved to your account so you can track their status.</p>
        <Link href={`/login?next=${encodeURIComponent(path)}`} className="btn-primary mt-4 inline-flex min-h-[44px] justify-center px-5 text-sm font-bold">Log in</Link>
      </div>
    );
  }

  if (loadError || !form) {
    const external = loadError?.code === "not_javlin_mode";
    return shell(
      <div className="card mt-6 p-6">
        <h1 className="text-xl font-extrabold text-ink-900">{external ? "This internship applies on the company website" : "Can’t open this application"}</h1>
        <p className="mt-2 text-sm text-ink-600">{external ? "Open the internship to use its Apply Now button." : loadError?.message}</p>
        <Link href={`/opportunities/${internshipId}`} className="btn-outline-blue mt-4 inline-flex min-h-[44px] px-4 text-sm font-bold">View the internship</Link>
      </div>
    );
  }

  if (step !== "done" && form.existingApplication) {
    return shell(
      <div className="card mt-6 p-6">
        <h1 className="text-xl font-extrabold text-ink-900">You have already applied</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-600">
          {form.internship.title} · {fmtDate(form.existingApplication.submittedAt)} <StatusBadge status={form.existingApplication.status} />
        </p>
        <Link href="/applications" className="btn-primary mt-4 inline-flex min-h-[44px] px-4 text-sm font-bold">View my applications</Link>
      </div>
    );
  }

  if (step !== "done" && !form.internship.accepting) {
    return shell(
      <div className="card mt-6 p-6">
        <h1 className="text-xl font-extrabold text-ink-900">Applications are closed</h1>
        <p className="mt-2 text-sm text-ink-600">{form.internship.title} is no longer accepting applications.</p>
      </div>
    );
  }

  // ----- helpers for steps -----
  function continueFromResume() {
    if (!selected) return;
    setStep(questions.length ? "questions" : "review");
  }
  function continueFromQuestions() {
    const v = validateAnswers(questions, answers);
    setErrors(v.errors);
    if (Object.keys(v.errors).length) {
      focusProblem();
      return;
    }
    setStep("review");
  }

  async function submit() {
    if (!selected || inFlight.current) return; // second click while the first is running: ignored
    const v = validateAnswers(questions, answers);
    if (Object.keys(v.errors).length) { setErrors(v.errors); setStep("questions"); focusProblem(); return; }
    if (!permission.current?.checked) {
      setMissingConsent(true);
      requestAnimationFrame(()=>permission.current?.focus());
      return;
    }
    if (!navigator.onLine) {
      setSubmitError("You’re offline. Keep this tab open. Reconnect and submit your application again.");
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitApplication({ internshipId, resumeId: selected.id, answers: v.answers, sharePhone, requestId: requestId.current });
      if (res.error || !res.data) { setSubmitError(res.error ?? "Could not submit. Please try again."); return; }
      if (res.data.result !== "already_applied") cue("complete");
      setResult(res.data);
      setStep("done");
    } catch {
      setSubmitError("We couldn’t confirm submission. Check My applications in another tab before trying again.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const stepIndex = { resume: 0, questions: 1, review: 2, done: 3 }[step];
  const steps = questions.length ? ["Resume", "Questions", "Review"] : ["Resume", "Review"];
  const shownIndex = questions.length ? stepIndex : step === "review" ? 1 : 0;

  // ----- done -----
  if (step === "done" && result) {
    const already = result.result === "already_applied";
    return shell(
      <div className="card mt-6 p-6">
        <div className="flex items-start gap-3">
          <Icon name="check-circle" className="mt-0.5 h-6 w-6 shrink-0 text-brand-blue" />
          <div>
            <h1 data-step-heading tabIndex={-1} className="text-xl font-extrabold text-ink-900">{already ? "You had already applied" : "Application submitted"}</h1>
            <p className="mt-1 text-sm text-ink-700">
              {already ? "We kept your original application." : <>Your application for <strong>{form.internship.title}</strong> at {form.internship.organization} has been submitted.</>}
            </p>
            <p className="mt-2 text-[12.5px] text-ink-600">
              Reference {result.applicationId.slice(0, 8).toUpperCase()} · {fmtDate(result.submittedAt)} · Status <StatusBadge status={result.status} />
            </p>
            <p className="mt-2 text-[12.5px] text-ink-600">A copy of your resume and answers is saved with the application. Editing your resume later will not change it.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/applications" className="btn-primary min-h-[44px] px-4 text-[13px] font-bold">View my applications</Link>
          <Link href="/opportunities/internships" className="btn-ghost min-h-[44px] px-4 text-[13px] font-bold">Browse more internships</Link>
        </div>
      </div>
    );
  }

  return shell(
    <>
      <h1 className="mt-4 text-2xl font-extrabold text-ink-900">Apply to {form.internship.title}</h1>
      <p className="text-sm text-ink-600">{form.internship.organization}</p>

      <ol className="mt-4 flex flex-wrap items-center gap-2 text-[12.5px] font-bold" aria-label="Progress">
        {steps.map((label, i) => (
          <li key={label} aria-current={i === shownIndex ? "step" : undefined} className={`flex items-center gap-2 ${i === shownIndex ? "text-brand-blue" : i < shownIndex ? "text-ink-800" : "text-ink-600"}`}>
            <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${i <= shownIndex ? "bg-brand-blue text-white" : "bg-surface-pale text-ink-500"}`}>{i + 1}</span>
            {label}{i < steps.length - 1 && <span aria-hidden className="mx-1 text-ink-300">·</span>}
          </li>
        ))}
      </ol>

      <div className="card mt-4 p-4 sm:p-6">
        {step === "resume" && (
          <section aria-label="Choose a resume">
            <h2 data-step-heading tabIndex={-1} className="text-base font-extrabold text-ink-900">Choose your resume</h2>
            <p className="mt-1 text-[13px] text-ink-600">Pick one saved resume. It is copied into your application when you submit.</p>
            {resumes.length === 0 ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Link href={`/resumes?new=builder&return=${internshipId}`} className="rounded-xl border border-brand-blue/40 bg-brand-blue-soft/60 p-4 hover:border-brand-blue">
                  <p className="text-[14px] font-extrabold text-ink-900">Create JAVLIN Resume</p>
                  <p className="mt-0.5 text-[12.5px] text-ink-600">Build it step by step with a live preview.</p>
                </Link>
                <Link href={`/resumes?new=external&return=${internshipId}`} className="rounded-xl border border-surface-border bg-white p-4 hover:border-ink-300">
                  <p className="text-[14px] font-extrabold text-ink-900">Use Existing Resume Link</p>
                  <p className="mt-0.5 text-[12.5px] text-ink-600">Google Drive, Google Docs, Canva or another link.</p>
                </Link>
              </div>
            ) : (
              <fieldset className="mt-4 grid gap-2">
                <legend className="sr-only">Saved resumes</legend>
                {resumes.map((r) => {
                  const link = sanitizeExternalUrl(r.externalUrl);
                  return (
                    <div key={r.id} className={`rounded-xl border p-3 ${resumeId === r.id ? "border-brand-blue bg-brand-blue-soft/50" : "border-surface-border"}`}>
                      <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                        <input type="radio" name="resume" className="mt-1 h-4 w-4 accent-brand-blue" checked={resumeId === r.id} onChange={() => setResumeId(r.id)} />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2"><span className="break-words text-[14px] font-extrabold text-ink-900">{r.title}</span>{pickDefaultResume(resumes)?.id === r.id && <DefaultBadge />}</span>
                          <span className="block text-[12.5px] text-ink-600">{resumeTypeLabel(r)} · updated {fmtDate(r.updatedAt)}</span>
                        </span>
                      </label>
                      <div className="ml-7 mt-1">
                        {r.kind === "builder" ? (
                          <button type="button" onClick={() => setPreview(r)} className="btn-ghost btn-xs min-h-[40px] px-2.5 text-[12.5px] font-bold">Preview</button>
                        ) : link ? (
                          <a href={link} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-xs min-h-[40px] px-2.5 text-[12.5px] font-bold">Open link <Icon name="external" className="h-3.5 w-3.5" /></a>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-3 pt-1 text-[12.5px] font-bold">
                  <Link href={`/resumes?new=builder&return=${internshipId}`} className="text-brand-blue hover:underline">+ Create JAVLIN resume</Link>
                  <Link href={`/resumes?new=external&return=${internshipId}`} className="text-brand-blue hover:underline">+ Add resume link</Link>
                </div>
              </fieldset>
            )}
            {selected?.kind === "external" && (
              <p className="mt-3 rounded-lg bg-surface-soft px-3 py-2 text-[12.5px] text-ink-700">
                You chose a link. JAVLIN saves the link but cannot check it or keep a copy of the document. Make sure it is shared so anyone with
                the link can view it. Otherwise the employer or JAVLIN team may not be able to open it.
              </p>
            )}
            <div className="mt-5 flex justify-end">
              <button type="button" disabled={!selected} onClick={continueFromResume} className="btn-primary min-h-[44px] px-5 text-[13px] font-bold disabled:opacity-50">Continue</button>
            </div>
          </section>
        )}

        {step === "questions" && (
          <section aria-label="Application questions">
            <h2 data-step-heading tabIndex={-1} className="text-base font-extrabold text-ink-900">Application questions</h2>
            <p className="mb-4 mt-1 text-[13px] text-ink-600">Asked by {form.internship.organization}. Fields marked * are required.</p>
            <ApplicationQuestionsForm questions={questions} answers={answers} errors={errors} onChange={setAnswer} />
            <div className="mt-5 flex justify-between gap-2">
              <button type="button" onClick={() => setStep("resume")} className="btn-ghost min-h-[44px] px-3 text-[13px] font-bold">Back</button>
              <button type="button" onClick={continueFromQuestions} className="btn-primary min-h-[44px] px-5 text-[13px] font-bold">Review</button>
            </div>
          </section>
        )}

        {step === "review" && selected && (
          <section aria-label="Review your application">
            <h2 data-step-heading tabIndex={-1} className="text-base font-extrabold text-ink-900">Review and submit</h2>
            <dl className="mt-4 grid gap-4 text-[13.5px]">
              <div>
                <dt className="text-[11.5px] font-extrabold uppercase tracking-wider text-ink-500">Internship</dt>
                <dd className="font-semibold text-ink-900">{form.internship.title} · {form.internship.organization}</dd>
              </div>
              <div>
                <dt className="flex items-center justify-between text-[11.5px] font-extrabold uppercase tracking-wider text-ink-500">Your details <span className="font-semibold normal-case tracking-normal text-ink-500">from your JAVLIN profile</span></dt>
                <dd className="mt-1 text-ink-800">
                  {profile?.name}<br />{user.email}<br />{[profile?.college, profile?.course].filter(Boolean).join(" · ")}
                </dd>
                {profile?.phone ? (
                  <label className="mt-2 flex min-h-[44px] cursor-pointer items-start gap-2 text-[12.5px] text-ink-700">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-blue" checked={sharePhone} disabled={submitting} onChange={(e) => {
                      setSharePhone(e.target.checked);
                      if (permission.current) permission.current.checked=false;
                    }} />
                    Include my profile phone number. Check your résumé for any contact details it already contains.
                  </label>
                ) : null}
              </div>
              <div>
                <dt className="flex items-center justify-between text-[11.5px] font-extrabold uppercase tracking-wider text-ink-500">
                  Resume <button type="button" onClick={() => setStep("resume")} className="font-bold normal-case tracking-normal text-brand-blue hover:underline">Change</button>
                </dt>
                <dd className="font-semibold text-ink-900">{selected.title} <span className="font-normal text-ink-600">· {resumeTypeLabel(selected)}</span></dd>
                {selected.kind === "builder" && <button type="button" onClick={() => setPreview(selected)} className="mt-1 text-[12.5px] font-bold text-brand-blue hover:underline">Preview resume</button>}
                {selected.kind === "external" && <p className="mt-1 break-all text-[12.5px] text-ink-600">{selected.externalUrl}, link only; JAVLIN does not keep a copy.</p>}
              </div>
              {questions.length > 0 && (
                <div>
                  <dt className="flex items-center justify-between text-[11.5px] font-extrabold uppercase tracking-wider text-ink-500">
                    Your answers <button type="button" onClick={() => setStep("questions")} className="font-bold normal-case tracking-normal text-brand-blue hover:underline">Edit</button>
                  </dt>
                  <dd>
                    <ol className="mt-1 grid gap-2">
                      {questions.map((q, i) => {
                        const v = validateAnswers([q], answers).answers[q.id];
                        const text = formatAnswer({ type: q.type, answer: v ?? null });
                        return (
                          <li key={q.id} className="rounded-lg border border-surface-border p-2.5">
                            <p className="font-semibold text-ink-900">{i + 1}. {q.text}</p>
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-ink-700">{text || <span className="text-ink-500">Not answered</span>}</p>
                          </li>
                        );
                      })}
                    </ol>
                  </dd>
                </div>
              )}
            </dl>
            {submitError && <p role="alert" className="mt-4 rounded-lg bg-brand-red-soft px-3 py-2 text-[13px] text-brand-red-ink">{submitError}</p>}
            <p className="mt-4 text-sm text-ink-700">Check the details above. You can’t edit this application after submission.</p>
            <label className="mt-3 flex min-h-[44px] cursor-pointer items-start gap-3 text-base leading-snug text-ink-900">
              <input key={form.internship.organization} id="apply-share" type="checkbox" required ref={permission} disabled={submitting}
                className="mt-0.5 h-5 w-5 shrink-0 accent-brand-blue"
                onChange={()=>setMissingConsent(false)}
                aria-invalid={missingConsent} aria-describedby={missingConsent?"apply-share-error":undefined}/>
              <span>I agree to share the details above, my résumé or link and any answers with JAVLIN{form.internship.organization.trim() ? " and "+form.internship.organization : ""} only for this application.</span>
            </label>
            {missingConsent && <p id="apply-share-error" role="alert" className="field-problem">Confirm sharing before submitting your application.</p>}
            <div className="mt-4 flex justify-between gap-2">
              <button type="button" onClick={() => setStep(questions.length ? "questions" : "resume")} disabled={submitting} className="btn-ghost min-h-[44px] px-3 text-[13px] font-bold">Back</button>
              <button type="button" id="apply-submit" onClick={submit} disabled={submitting} aria-busy={submitting} className="btn-primary min-h-[44px] px-5 text-[13px] font-bold disabled:opacity-60">
                {submitting ? "Submitting…" : submitError ? "Try again" : "Submit application"}
              </button>
            </div>
          </section>
        )}
      </div>

      {preview?.content && preview.template && (
        <ResumeModal title={preview.title} wide onClose={() => setPreview(null)}>
          <ResumeSheet content={preview.content} template={preview.template} />
        </ResumeModal>
      )}
    </>
  );
}
