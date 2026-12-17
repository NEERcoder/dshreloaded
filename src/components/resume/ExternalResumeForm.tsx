import { useState } from "react";
import { authInput, authLabel, authError } from "../auth/authStyles";
import {
  createExternalResume,
  updateExternalResume,
  type ResumeRecord,
} from "../../lib/resumeAccess";
import {
  PROVIDER_LABEL,
  guessProvider,
  validateExternalResumeUrl,
  type ExternalProvider,
} from "../../lib/resume/schema";

const PROVIDERS: ExternalProvider[] = ["google_drive", "google_docs", "canva", "other"];

const HOW_TO_SHARE: Record<ExternalProvider, string[]> = {
  google_drive: [
    "Open the file in Google Drive and click Share.",
    "Under General access, choose “Anyone with the link” and set the role to Viewer.",
    "Click Copy link and paste it here.",
  ],
  google_docs: [
    "Open the document and click Share.",
    "Under General access, choose “Anyone with the link” and set the role to Viewer.",
    "Click Copy link and paste it here.",
  ],
  canva: [
    "In Canva, click Share, then choose a view-only link.",
    "Set it so anyone with the link can view.",
    "Copy the link and paste it here.",
  ],
  other: [
    "Use a link that opens in a browser without signing in.",
    "It must start with https://.",
    "Prefer a view-only link, not an edit link.",
  ],
};

export default function ExternalResumeForm({
  initial, onSaved, onCancel,
}: { initial?: ResumeRecord | null; onSaved: (r: ResumeRecord) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? "My Resume");
  const [provider, setProvider] = useState<ExternalProvider>(initial?.externalProvider ?? "google_drive");
  const [url, setUrl] = useState(initial?.externalUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A pasted link tells us which provider it is, so the student rarely has to.
  const onUrlChange = (value: string) => {
    setUrl(value);
    setError(null);
    if (!initial || value !== initial.externalUrl) {
      const guess = guessProvider(value);
      if (guess !== "other") setProvider(guess);
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    const checked = validateExternalResumeUrl(provider, url);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }
    setSaving(true);
    try {
      const input = { title, provider, url: checked.url };
      const res = initial ? await updateExternalResume(initial.id, input) : await createExternalResume(input);
      if (res.error || !res.data) {
        setError(res.error ?? "Could not save.");
        return;
      }
      onSaved(res.data);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save this resume link.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto grid max-w-2xl gap-4" noValidate>
      <div>
        <label htmlFor="ext-title" className={authLabel}>Resume name</label>
        <input id="ext-title" className={authInput} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Research Internship Resume" />
      </div>

      <fieldset>
        <legend className={authLabel}>Where is it hosted?</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {PROVIDERS.map((p) => (
            <label
              key={p}
              className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border px-2 text-center text-[13px] font-bold ${
                provider === p ? "border-brand-blue bg-brand-blue-soft text-brand-blue-dark" : "border-surface-border bg-white text-ink-700 hover:border-ink-300"
              }`}
            >
              <input type="radio" name="provider" className="sr-only" checked={provider === p} onChange={() => { setProvider(p); setError(null); }} />
              {PROVIDER_LABEL[p]}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="ext-url" className={authLabel}>Resume link</label>
        <input id="ext-url" inputMode="url" autoComplete="off" spellCheck={false} className={authInput} value={url} onChange={(e) => onUrlChange(e.target.value)} placeholder="https://" aria-invalid={!!error} aria-describedby="ext-help" />
      </div>

      <div id="ext-help" className="rounded-xl border border-surface-border bg-brand-blue-pale/60 p-3.5 text-[13px] text-ink-700">
        <p className="font-bold text-ink-900">Let recruiters open it</p>
        <ol className="mt-1.5 list-decimal space-y-0.5 pl-5">
          {HOW_TO_SHARE[provider].map((line) => <li key={line}>{line}</li>)}
        </ol>
        <p className="mt-2 text-[12.5px] text-ink-600">
          JAVLIN never opens or checks your link and cannot change its sharing. If it is private, the organiser will see an
          access-denied page. Open it in a private window to test.
        </p>
      </div>

      {error && <p role="alert" className={authError}>{error}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn-ghost min-h-[44px] text-[13px] font-bold">Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary min-h-[44px] text-[13px] font-bold disabled:opacity-60">
          {saving ? "Saving…" : initial ? "Save link" : "Add resume link"}
        </button>
      </div>
    </form>
  );
}
