import type { FormEvent, ReactNode } from "react";
import CollegeSearch from "../CollegeSearch";
import Icon from "../Icon";
import {
  MAX_HEADLINE_CHARS,
  countHeadlineWords,
  normalizeHeadline,
  type CollegeRecord,
  type ProfileRecord,
} from "../../lib/dataAccess";
import {
  GENDER_OPTIONS,
  profileFormProgress,
  yearLabel,
  type DashboardFormState,
} from "../../lib/dashboardForm";

type Props = {
  profile: ProfileRecord | null;
  form: DashboardFormState;
  setForm: (next: DashboardFormState) => void;
  setHeadlineError: (message: string | null) => void;
  colleges: CollegeRecord[];
  graduationYearOptions: number[];
  hasPhoto: boolean;
  saving: boolean;
  saveError: string | null;
  headlineError: string | null;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
};

type FieldProps = {
  id: string;
  label: string;
  icon: "user" | "users" | "building" | "book" | "calendar" | "pen" | "instagram" | "phone";
  done: boolean;
  optional?: boolean;
  full?: boolean;
  college?: boolean;
  prefix?: boolean;
  counter?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
};

function Field({
  id,
  label,
  icon,
  done,
  optional,
  full,
  college,
  prefix,
  counter,
  hint,
  error,
  children,
}: FieldProps) {
  const classes = [
    "dash-field",
    full ? "dash-field--full" : "",
    college ? "dash-field--college" : "",
    prefix ? "dash-field--prefix" : "",
    done ? "is-done" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes}>
      <div className="dash-field__top">
        <label className="dash-field__label" htmlFor={id}>
          <span className="dash-field__icon" aria-hidden="true">
            <Icon name={icon} className="h-3.5 w-3.5" />
          </span>
          <span className="dash-field__name">
            {label}
            {optional ? <em>optional</em> : null}
          </span>
        </label>
        {counter}
        {done ? (
          <span className="dash-field__check" aria-hidden="true">
            <Icon name="check" className="h-3 w-3" />
          </span>
        ) : null}
      </div>
      {children}
      {hint ? <p className="dash-field__hint">{hint}</p> : null}
      {error ? (
        <p className="dash-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The profile create/edit form, kept functionally identical to the sign-up flow. */
export default function ProfileEditor({
  profile,
  form,
  setForm,
  setHeadlineError,
  colleges,
  graduationYearOptions,
  hasPhoto,
  saving,
  saveError,
  headlineError,
  onSubmit,
  onCancel,
}: Props) {
  const heading = profile ? "Edit your profile" : "Complete your profile";
  const progress = profileFormProgress(form, hasPhoto);
  const nextUp = progress.missing.slice(0, 2).join(", ");

  return (
    <section className="dash-card dash-card--editor" aria-labelledby="dash-editor-title">
      <div className="dash-card__head">
        <div>
          <h2 id="dash-editor-title">{heading}</h2>
          {!profile ? (
            <p>Your account is ready — just a few details left before you can use the hub.</p>
          ) : (
            <p>Shown on your profile.</p>
          )}
        </div>
        {profile ? (
          <button type="button" className="dash-btn dash-btn--ghost dash-btn--sm" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>

      <div className="dash-editor-meter">
        <div className="dash-editor-meter__top">
          <span className="dash-editor-meter__label">
            <Icon name="user" className="h-3.5 w-3.5" /> Profile details
          </span>
          <b>{progress.percent}%</b>
        </div>
        <div
          className="dash-editor-meter__bar"
          role="progressbar"
          aria-label="Profile details completed"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
        >
          <span style={{ width: `${progress.percent}%` }} />
        </div>
        <p className="dash-editor-meter__hint">
          {progress.missing.length
            ? `${progress.filled} of ${progress.total} done · next: ${nextUp}${progress.missing.length > 2 ? ` +${progress.missing.length - 2}` : ""}`
            : "All profile details complete — save to update your dashboard."}
        </p>
      </div>

      {profile && !normalizeHeadline(profile.headline) ? (
        <p className="dash-note">
          One thing left: add a headline below. It is the short line other students read on your CIRCLE profile.
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="dash-form" noValidate={false}>
        <div className="dash-form__grid">
          <Field id="dash-full-name" label="Full name" icon="user" full done={form.fullName.trim().length > 0}>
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
          </Field>

          <Field
            id="dash-college"
            label="College"
            icon="building"
            full
            college
            done={form.collegeId.trim().length > 0}
          >
            <CollegeSearch
              id="dash-college"
              label="College"
              colleges={colleges}
              value={form.collegeId}
              onChange={(id) => setForm({ ...form, collegeId: id })}
              disabled={saving}
            />
          </Field>

          <Field id="dash-course" label="Course" icon="book" done={form.course.trim().length > 0}>
            <input
              id="dash-course"
              type="text"
              required
              disabled={saving}
              value={form.course}
              onChange={(e) => setForm({ ...form, course: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="e.g. BSc Physics"
            />
          </Field>

          <Field id="dash-year" label="Year of study" icon="calendar" done={form.yearOfStudy.trim().length > 0}>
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
          </Field>

          <Field
            id="dash-graduation-year"
            label="Graduation year"
            icon="calendar"
            done={form.graduationYear.trim().length > 0}
          >
            <select
              id="dash-graduation-year"
              required
              disabled={saving}
              value={form.graduationYear}
              onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="" disabled>Year</option>
              {graduationYearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </Field>

          <Field id="dash-gender" label="Gender" icon="users" done={form.gender.trim().length > 0}>
            <select
              id="dash-gender"
              required
              disabled={saving}
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="" disabled>Select</option>
              {GENDER_OPTIONS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </Field>

          <Field
            id="dash-headline"
            label="Headline"
            icon="pen"
            full
            done={form.headline.trim().length > 0}
            counter={
              <span
                className={`dash-field__counter ${countHeadlineWords(form.headline) > 60 ? "is-over" : ""}`}
              >
                {countHeadlineWords(form.headline)}/60 words
              </span>
            }
            hint="Required — a short introduction shown on your public profile, up to 60 words."
            error={headlineError}
          >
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
              className="field-input min-h-[58px] resize-y disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="e.g. BSc Physics · ML enthusiast"
            />
            <span id="dash-headline-help" className="sr-only">
              Required. A short introduction shown on your public profile — up to 60 words.
            </span>
          </Field>

          <Field
            id="dash-instagram"
            label="Instagram"
            icon="instagram"
            optional
            prefix
            done={form.instagramHandle.trim().length > 0}
            hint="Username only — shown on your public profile."
          >
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-500"
              >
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
                className="field-input disabled:opacity-60 disabled:cursor-not-allowed"
                placeholder="neer_singh"
              />
            </div>
          </Field>

          <Field
            id="dash-phone"
            label="Phone"
            icon="phone"
            optional
            done={form.phone.trim().length > 0}
            hint="Never public — only a team captain can see it."
          >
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
          </Field>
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
