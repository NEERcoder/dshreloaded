import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import {
  BADGE_IMAGE_MAX_BYTES,
  BADGE_IMAGE_TYPES,
  deleteBadge,
  getAdminBadges,
  getBadgeEarnedCounts,
  saveBadge,
  setBadgeActive,
  uploadBadgeImage,
} from "../../lib/badgesAccess";
import {
  BADGE_METRICS,
  MAX_BADGE_RULES,
  badgeRules,
  badgeRulesText,
  isBadgeMetric,
  legacyCriteriaForRules,
  normalizeBadgeRules,
  validateBadgeDraft,
  type BadgeCriteriaMode,
  type BadgeRecord,
  type BadgeRule,
} from "../../lib/badges";

type FormRule = { metric: string; threshold: string };

type FormState = {
  name: string;
  description: string;
  imageUrl: string | null;
  criteriaRules: FormRule[];
  criteriaMode: BadgeCriteriaMode;
  active: boolean;
  sortOrder: string;
};

const BLANK_FORM: FormState = {
  name: "",
  description: "",
  imageUrl: null,
  criteriaRules: [{ metric: "competitions", threshold: "1" }],
  criteriaMode: "all",
  active: true,
  sortOrder: "0",
};

function toForm(badge: BadgeRecord): FormState {
  return {
    name: badge.name,
    description: badge.description,
    imageUrl: badge.imageUrl,
    criteriaRules: badgeRules(badge).map((rule) => ({
      metric: rule.metric,
      threshold: String(rule.threshold),
    })),
    criteriaMode: badge.criteriaMode === "any" ? "any" : "all",
    active: badge.active,
    sortOrder: String(badge.sortOrder),
  };
}

function rulesFromForm(form: FormState): BadgeRule[] {
  const rules: BadgeRule[] = [];
  for (const rule of form.criteriaRules) {
    if (!isBadgeMetric(rule.metric)) continue;
    rules.push({ metric: rule.metric, threshold: Number.parseInt(rule.threshold, 10) });
  }
  return normalizeBadgeRules(rules);
}

const labelClass = "block text-xs font-bold uppercase tracking-wider text-ink-500";
const inputClass =
  "mt-1.5 w-full rounded-xl border border-surface-border bg-white px-3.5 py-2.5 text-sm text-ink-800 outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20";

export default function BadgeManager({ onSaved }: { onSaved: (msg: string) => void }) {
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [earnedCounts, setEarnedCounts] = useState<Record<string, number> | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable" | "error">("loading");
  const [failure, setFailure] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(BLANK_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setState("loading");
    setFailure(null);
    const [result, countsResult] = await Promise.all([getAdminBadges(), getBadgeEarnedCounts()]);
    if (result.status === "ok") {
      setBadges(result.badges);
      setEarnedCounts(countsResult.status === "ok" ? countsResult.counts : null);
      setState("ready");
    } else {
      setBadges([]);
      setEarnedCounts(null);
      setFailure(result.error);
      setState(result.status);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function resetForm() {
    setForm(BLANK_FORM);
    setEditingId(null);
    setFormError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!BADGE_IMAGE_TYPES.includes(file.type)) {
      setFormError("Use a JPG, PNG or WebP image.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (file.size > BADGE_IMAGE_MAX_BYTES) {
      setFormError("Badge image must be 2 MB or smaller.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setUploading(true);
    setFormError(null);
    const result = await uploadBadgeImage(file);
    setUploading(false);
    if (result.status === "ok") {
      setForm((current) => ({ ...current, imageUrl: result.url }));
    } else if (result.status === "unavailable") {
      setFailure(result.error);
      setState("unavailable");
    } else {
      setFormError(result.error);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const validation = validateBadgeDraft({
      name: form.name,
      description: form.description,
      criteriaRules: rulesFromForm(form),
      criteriaMode: form.criteriaMode,
    });
    if (validation) {
      setFormError(validation);
      return;
    }
    const rules = rulesFromForm(form);
    const legacy = legacyCriteriaForRules(rules);
    const sortOrder = Number.parseInt(form.sortOrder, 10);
    setSaving(true);
    setFormError(null);
    const result = await saveBadge(
      {
        name: form.name.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl,
        criteriaMetric: legacy.criteriaMetric,
        criteriaThreshold: legacy.criteriaThreshold,
        criteriaRules: rules,
        criteriaMode: form.criteriaMode,
        active: form.active,
        sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
      },
      editingId ?? undefined
    );
    setSaving(false);
    if (result.status === "ok") {
      onSaved(editingId ? "Badge updated." : "Badge added.");
      resetForm();
      load();
    } else if (result.status === "unavailable") {
      setFailure(result.error);
      setState("unavailable");
    } else {
      setFormError(result.error);
    }
  }

  async function toggleActive(badge: BadgeRecord) {
    setBusyId(badge.id);
    const result = await setBadgeActive(badge.id, !badge.active);
    setBusyId(null);
    if (result.status === "ok") {
      setBadges((current) => current.map((item) => (item.id === badge.id ? { ...item, active: !item.active } : item)));
      onSaved(badge.active ? `“${badge.name}” hidden from students.` : `“${badge.name}” is now visible to students.`);
    } else if (result.status === "unavailable") {
      setFailure(result.error);
      setState("unavailable");
    } else {
      onSaved(result.error);
    }
  }

  async function remove(badge: BadgeRecord) {
    if (!window.confirm(`Delete the badge “${badge.name}”? Students will lose it right away.`)) return;
    setBusyId(badge.id);
    const result = await deleteBadge(badge.id);
    setBusyId(null);
    if (result.status === "ok") {
      onSaved(`Deleted “${badge.name}”.`);
      if (editingId === badge.id) resetForm();
      setBadges((current) => current.filter((item) => item.id !== badge.id));
    } else if (result.status === "unavailable") {
      setFailure(result.error);
      setState("unavailable");
    } else {
      onSaved(result.error);
    }
  }

  if (state === "loading") {
    return (
      <div className="card p-6" role="status" aria-live="polite">
        Loading badges…
      </div>
    );
  }

  if (state === "unavailable") {
    return (
      <div className="card border-dashed p-6 sm:p-8">
        <p className="eyebrow">Badges</p>
        <h2 className="section-title mt-2 text-xl text-ink-900">Badges aren't enabled on this project yet.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">
          Apply <code className="rounded bg-surface-soft px-1.5 py-0.5 font-mono text-xs">supabase/migrations/023_badges.sql</code>{" "}
          in the Supabase SQL editor, then reload this page. The migration adds the badges table, the row-level
          security policies and the badge-images storage bucket.
        </p>
        {failure && <p className="mt-2 text-xs text-ink-500">The database said: {failure}</p>}
        <button type="button" className="btn-ghost mt-4 text-xs font-bold" onClick={load}>
          Check again
        </button>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="card border-dashed p-6 sm:p-8">
        <p className="eyebrow">Badges</p>
        <h2 className="section-title mt-2 text-xl text-ink-900">Badges couldn't load.</h2>
        <p className="mt-1 text-sm text-brand-red-ink">{failure}</p>
        <button type="button" className="btn-ghost mt-4 text-xs font-bold" onClick={load}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Badges</p>
            <h2 className="section-title mt-1 text-xl text-ink-900">
              {editingId ? "Edit badge" : "Add a badge"}
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              Combine any activity counts into one rule — every condition or at least one. A student earns the
              badge the moment their activity meets it; progress shows on their dashboard.
            </p>
          </div>
          {editingId && (
            <button type="button" className="btn-ghost text-xs font-bold" onClick={resetForm}>
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
          <label className="sm:col-span-2">
            <span className={labelClass}>Badge name</span>
            <input
              className={inputClass}
              value={form.name}
              maxLength={80}
              placeholder="e.g. Competition Starter"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
          </label>

          <label className="sm:col-span-2">
            <span className={labelClass}>Short description (optional)</span>
            <textarea
              className={`${inputClass} min-h-[72px]`}
              value={form.description}
              maxLength={320}
              placeholder="Shown under the badge name on the student dashboard."
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </label>

          <div className="sm:col-span-2 rounded-2xl border border-surface-border bg-surface-soft/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={labelClass}>Criteria</span>
              {form.criteriaRules.length > 1 && (
                <div className="flex items-center gap-1 rounded-full border border-surface-border bg-white p-0.5" role="radiogroup" aria-label="How criteria combine">
                  {(["all", "any"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={form.criteriaMode === mode}
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        form.criteriaMode === mode ? "bg-brand-navy text-white" : "text-ink-600"
                      }`}
                      onClick={() => setForm({ ...form, criteriaMode: mode })}
                    >
                      {mode === "all" ? "Meet all" : "Meet any one"}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 space-y-2">
              {form.criteriaRules.map((rule, index) => (
                <div key={index} className="grid grid-cols-[1fr_6.5rem_auto] items-end gap-2">
                  <label>
                    <span className="sr-only">Activity</span>
                    <select
                      className={inputClass}
                      value={rule.metric}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (!isBadgeMetric(value)) return;
                        setForm({
                          ...form,
                          criteriaRules: form.criteriaRules.map((item, i) =>
                            i === index ? { ...item, metric: value } : item
                          ),
                        });
                      }}
                    >
                      {BADGE_METRICS.map((metric) => (
                        <option key={metric.id} value={metric.id}>
                          {metric.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="sr-only">At least</span>
                    <input
                      className={inputClass}
                      type="number"
                      min={1}
                      max={100000}
                      step={1}
                      value={rule.threshold}
                      aria-label={`Minimum count for condition ${index + 1}`}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          criteriaRules: form.criteriaRules.map((item, i) =>
                            i === index ? { ...item, threshold: event.target.value } : item
                          ),
                        })
                      }
                      required
                    />
                  </label>
                  <button
                    type="button"
                    className="h-10 rounded-xl px-2.5 text-xs font-bold text-ink-500 hover:bg-brand-red-soft hover:text-brand-red-ink disabled:opacity-40"
                    disabled={form.criteriaRules.length <= 1}
                    aria-label={`Remove condition ${index + 1}`}
                    onClick={() =>
                      setForm({ ...form, criteriaRules: form.criteriaRules.filter((_, i) => i !== index) })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-ghost rounded-xl border border-surface-border px-3 py-1.5 text-xs font-bold disabled:opacity-40"
                disabled={form.criteriaRules.length >= MAX_BADGE_RULES}
                onClick={() =>
                  setForm({
                    ...form,
                    criteriaRules: [...form.criteriaRules, { metric: "connections", threshold: "1" }],
                  })
                }
              >
                + Add condition
              </button>
              <span className="text-xs text-ink-500">
                Awarded when: {badgeRulesText({ criteriaRules: rulesFromForm(form), criteriaMode: form.criteriaMode, criteriaMetric: "competitions", criteriaThreshold: 1 })}
              </span>
            </div>
          </div>

          <div className="sm:col-span-2">
            <span className={labelClass}>Badge image</span>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <span className="flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-2xl border border-surface-border bg-surface-soft">
                {form.imageUrl ? (
                  <img src={form.imageUrl} alt="Badge preview" className="h-full w-full object-cover" />
                ) : (
                  <Icon name="award" className="h-7 w-7 text-ink-400" />
                )}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn-ghost cursor-pointer rounded-xl border border-surface-border px-3.5 py-2 text-xs font-bold">
                  {uploading ? "Uploading…" : form.imageUrl ? "Replace image" : "Upload image"}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={uploading}
                    onChange={handleImage}
                  />
                </label>
                {form.imageUrl && (
                  <button
                    type="button"
                    className="text-xs font-bold text-ink-500 hover:text-brand-red-ink"
                    onClick={() => setForm({ ...form, imageUrl: null })}
                  >
                    Remove image
                  </button>
                )}
                <span className="text-xs text-ink-400">JPG, PNG or WebP · up to 2 MB</span>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2.5 self-end pb-1 text-sm font-semibold text-ink-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-surface-border"
              checked={form.active}
              onChange={(event) => setForm({ ...form, active: event.target.checked })}
            />
            Visible to students
          </label>

          <label>
            <span className={labelClass}>Order (lower shows first)</span>
            <input
              className={inputClass}
              type="number"
              step={1}
              value={form.sortOrder}
              onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
            />
          </label>

          {formError && (
            <p className="sm:col-span-2 rounded-xl bg-brand-red-soft px-3.5 py-2.5 text-sm font-semibold text-brand-red-ink" role="alert">
              {formError}
            </p>
          )}

          <div className="sm:col-span-2 flex flex-wrap gap-2">
            <button type="submit" className="btn-primary px-4 py-2.5 text-sm font-bold" disabled={saving || uploading}>
              {saving ? "Saving…" : editingId ? "Save changes" : "Add badge"}
            </button>
            {editingId && (
              <button type="button" className="btn-ghost px-4 py-2.5 text-sm font-bold" onClick={resetForm}>
                Discard
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink-700">
            All badges <span className="text-ink-400">({badges.length})</span>
          </h3>
        </div>
        {badges.length === 0 ? (
          <div className="card border-dashed p-6 text-center">
            <p className="text-sm font-semibold text-ink-700">No badges yet</p>
            <p className="mt-1 text-xs text-ink-500">Add the first badge above; students see it on their dashboard right away.</p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {badges.map((badge) => (
              <li
                key={badge.id}
                className="card flex flex-wrap items-center gap-3 p-3.5 sm:flex-nowrap"
              >
                <span className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-xl border border-surface-border bg-surface-soft">
                  {badge.imageUrl ? (
                    <img src={badge.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Icon name="award" className="h-5 w-5 text-ink-400" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink-900">
                    <span className="truncate">{badge.name}</span>
                    {!badge.active && (
                      <span className="rounded-full bg-surface-border px-2 py-0.5 text-[11px] font-bold text-ink-600">
                        Hidden
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {badgeRulesText(badge)} · order {badge.sortOrder}
                    {earnedCounts
                      ? ` · ${earnedCounts[badge.id] ?? 0} student${(earnedCounts[badge.id] ?? 0) === 1 ? "" : "s"} earned`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-none items-center gap-1.5">
                  <button
                    type="button"
                    className="btn-ghost rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50"
                    disabled={busyId === badge.id}
                    onClick={() => toggleActive(badge)}
                  >
                    {badge.active ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50"
                    disabled={busyId === badge.id}
                    onClick={() => {
                      setEditingId(badge.id);
                      setForm(toForm(badge));
                      setFormError(null);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-red-ink hover:bg-brand-red-soft disabled:opacity-50"
                    disabled={busyId === badge.id}
                    onClick={() => remove(badge)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
