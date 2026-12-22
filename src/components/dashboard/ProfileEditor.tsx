import type { FormEvent } from "react";
import CollegeSearch from "../CollegeSearch";
import Icon from "../Icon";
import {
  MAX_HEADLINE_CHARS,
  countHeadlineWords,
  normalizeHeadline,
  type CollegeRecord,
  type ProfileRecord,
} from "../../lib/dataAccess";
import { GENDER_OPTIONS, yearLabel, type DashboardFormState } from "../../lib/dashboardForm";

type Props = {
  profile: ProfileRecord | null;
  form: DashboardFormState;
  setForm: (next: DashboardFormState) => void;
  setHeadlineError: (message: string | null) => void;
  colleges: CollegeRecord[];
  graduationYearOptions: number[];
  saving: boolean;
  saveError: string | null;
  headlineError: string | null;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
};

/** The profile create/edit form, kept functionally identical to the sign-up flow. */
export default function ProfileEditor({
  profile,
  form,
  setForm,
  setHeadlineError,
  colleges,
  graduationYearOptions,
  saving,
  saveError,
  headlineError,
  onSubmit,
  onCancel,
}: Props) {
  const heading = profile ? "Edit your profile" : "Complete your profile";

  return (
    <section className="dash-card dash-card--editor" aria-labelledby="dash-editor-title">
      <div className="dash-card__head">
        <div>
          <h2 id="dash-editor-title">{heading}</h2>
          {!profile ? (
            <p>Your account is ready — just a few details left before you can use the hub.</p>
          ) : (
            <p>Everything here appears on your JAVLIN profile.</p>
          )}
        </div>
        {profile ? (
          <button type="button" className="dash-btn dash-btn--ghost dash-btn--sm" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>

      {profile && !normalizeHeadline(profile.headline) ? (
        <p className="dash-note">
          One thing left: add a headline below. It is the short line other students read on your CIRCLE profile.
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="dash-form" noValidate={false}>
        <div className="dash-form__grid">
          <div className="dash-form__full">
            <label className="field-label" htmlFor="dash-full-name">Full Name</label>
            <input
              id="dash-full-name"
              type="text"
              required
              disabled={saving}
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="e.g. Ananya Sharma"
            />
          </div>

          <div className="dash-form__full">
            <CollegeSearch
              id="dash-college"
              label="College"
              colleges={colleges}
              value={form.collegeId}
              onChange={(id) => setForm({ ...form, collegeId: id })}
              disabled={saving}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="dash-course">Course</label>
            <input
              id="dash-course"
              type="text"
              required
              disabled={saving}
              value={form.course}
              onChange={(e) => setForm({ ...form, course: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="e.g. BSc (Hons) Physics"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="dash-gender">Gender</label>
            <select
              id="dash-gender"
              required
              disabled={saving}
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="" disabled>Select gender</option>
              {GENDER_OPTIONS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="dash-year">Year of Study</label>
            <select
              id="dash-year"
              required
              disabled={saving}
              value={form.yearOfStudy}
              onChange={(e) => setForm({ ...form, yearOfStudy: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="" disabled>Select year</option>
              {[1, 2, 3, 4, 5, 6].map((y) => (
                <option key={y} value={y}>{yearLabel(y)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="dash-graduation-year">Graduation Year / Post-Graduation Year</label>
            <select
              id="dash-graduation-year"
              required
              disabled={saving}
              value={form.graduationYear}
              onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="" disabled>Select year</option>
              {graduationYearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="dash-form__full">
            <div className="dash-form__label-row">
              <label className="field-label" htmlFor="dash-headline">
                Headline <span aria-hidden="true" className="text-brand-red-ink">*</span>
              </label>
              <span className={`text-[11px] font-semibold ${countHeadlineWords(form.headline) > 60 ? "text-brand-red-ink" : "text-ink-500"}`}>
                {countHeadlineWords(form.headline)}/60 words
              </span>
            </div>
            <textarea
              id="dash-headline"
              rows={2}
              required
              aria-required="true"
              aria-invalid={headlineError ? true : undefined}
              aria-describedby="dash-headline-help"
              maxLength={MAX_HEADLINE_CHARS}
              disabled={saving}
              value={form.headline}
              onChange={(e) => {
                setForm({ ...form, headline: e.target.value });
                if (headlineError) setHeadlineError(null);
              }}
              className="field-input min-h-[64px] resize-y disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="A short line shown on your public profile, e.g. BSc Physics student | ML enthusiast"
            />
            <p id="dash-headline-help" className="mt-1 text-[11px] font-semibold text-ink-500">
              Required. A short introduction shown on your public profile — up to 60 words.
            </p>
            {headlineError ? (
              <p role="alert" className="mt-1 text-[11px] font-bold text-brand-red-ink">
                {headlineError}
              </p>
            ) : null}
          </div>

          <div>
            <label className="field-label" htmlFor="dash-instagram">
              Instagram <span className="font-medium normal-case text-ink-500">(optional)</span>
            </label>
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-500">
                @
              </span>
              <input
                id="dash-instagram"
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={30}
                disabled={saving}
                value={form.instagramHandle}
                onChange={(e) => setForm({ ...form, instagramHandle: e.target.value.replace(/^@+/, "") })}
                className="field-input pl-7 disabled:opacity-60 disabled:cursor-not-allowed"
                placeholder="neer_singh"
              />
            </div>
            <p className="mt-1 text-[11px] font-semibold text-ink-500">
              Username only — this appears on your public profile.
            </p>
          </div>

          <div>
            <label className="field-label" htmlFor="dash-phone">
              Phone <span className="font-medium normal-case text-ink-500">(optional)</span>
            </label>
            <input
              id="dash-phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              maxLength={20}
              disabled={saving}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="+91 98765 43210"
            />
            <p className="mt-1 text-[11px] font-semibold text-ink-500">
              Never verified and never public — only the captain of a team you belong to can see it.
            </p>
          </div>
        </div>

        {saveError ? (
          <div role="alert" className="dash-form__error">
            {saveError}
          </div>
        ) : null}

        <div className="dash-form__actions">
          <button type="submit" disabled={saving} className="dash-btn dash-btn--primary disabled:opacity-60">
            {saving ? (
              <>
                <Icon name="loader" className="h-4 w-4 animate-spin" /> Saving…
              </>
            ) : (
              <>
                <Icon name="check" className="h-4 w-4" /> {profile ? "Save changes" : "Save and continue"}
              </>
            )}
          </button>
          {profile ? (
            <button type="button" onClick={onCancel} disabled={saving} className="dash-btn dash-btn--secondary">
              Cancel
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}
