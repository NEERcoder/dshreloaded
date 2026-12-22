import type { ChangeEvent } from "react";
import { StudentAvatar } from "../circle/StudentCard";
import Icon from "../Icon";
import { Link } from "../../lib/router";
import { instagramProfileUrl, type CollegeRecord, type ProfileRecord } from "../../lib/dataAccess";
import { yearLabel } from "../../lib/dashboardForm";

type Props = {
  profile: ProfileRecord;
  selectedCollege: CollegeRecord | null;
  email: string | null | undefined;
  saveSuccess: boolean;
  avatarPreview: string | null;
  avatarSaving: boolean;
  avatarError: string | null;
  visibilitySaving: boolean;
  visibilityError: string | null;
  onAvatarChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onToggleVisibility: () => void;
  onEdit: () => void;
};

/** Read-only profile details plus owner-only photo and visibility controls. */
export default function ProfileSummary({
  profile,
  selectedCollege,
  email,
  saveSuccess,
  avatarPreview,
  avatarSaving,
  avatarError,
  visibilitySaving,
  visibilityError,
  onAvatarChange,
  onToggleVisibility,
  onEdit,
}: Props) {
  const instagramUrl = instagramProfileUrl(profile.instagramHandle);

  return (
    <div className="dash-cols2">
      <section className="dash-card" aria-labelledby="dash-profile-title">
        <div className="dash-card__head">
          <div>
            <h2 id="dash-profile-title">Your profile</h2>
            <p>The details students see on CIRCLE{email ? ` · ${email}` : ""}</p>
          </div>
          <Link href={`/circle/${profile.userId}`} className="dash-link">View public profile</Link>
        </div>

        <dl className="dash-details">
          <div>
            <dt>Full name</dt>
            <dd>{profile.fullName}</dd>
          </div>
          <div>
            <dt>College</dt>
            <dd>{selectedCollege?.name || "Not listed"}</dd>
          </div>
          <div>
            <dt>Course</dt>
            <dd>{profile.course || "Not added"}</dd>
          </div>
          <div>
            <dt>Year of study</dt>
            <dd>{profile.yearOfStudy ? yearLabel(profile.yearOfStudy) : "Not added"}</dd>
          </div>
          <div>
            <dt>Graduation year</dt>
            <dd>{profile.graduationYear || "Not added"}</dd>
          </div>
          <div>
            <dt>Gender</dt>
            <dd>{profile.gender || "Not added"}</dd>
          </div>
          <div className="dash-details__full">
            <dt>Headline</dt>
            <dd>
              {profile.headline ? (
                profile.headline
              ) : (
                <span className="dash-headline-missing">
                  Your profile needs a headline — it is the one line others see on CIRCLE.
                  <button type="button" onClick={onEdit}>Add headline</button>
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt>Instagram</dt>
            <dd>
              {profile.instagramHandle && instagramUrl ? (
                <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="dash-link dash-link--inline">
                  @{profile.instagramHandle}
                  <Icon name="external" className="h-3.5 w-3.5" />
                </a>
              ) : (
                "Not added"
              )}
            </dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>
              {profile.phone || "Not added"}
              <span className="dash-details__hint">Visible only to you and students on a team with you.</span>
            </dd>
          </div>
        </dl>
        {saveSuccess ? (
          <p className="dash-saved-note" role="status" aria-live="polite">Profile saved. Your dashboard is up to date.</p>
        ) : null}
      </section>

      <section className="dash-card" aria-labelledby="dash-photo-title">
        <div className="dash-card__head">
          <div>
            <h2 id="dash-photo-title">Photo &amp; visibility</h2>
            <p>How you appear in CIRCLE and on your public profile link.</p>
          </div>
        </div>

        <div className="dash-photo">
          {avatarPreview ? (
            <img src={avatarPreview} alt="Your photo, preview" className="dash-photo__img" />
          ) : (
            <StudentAvatar src={profile.avatarUrl} name={profile.fullName} className="h-16 w-16 text-xl ring-2 ring-white" />
          )}
          <div className="dash-photo__picker">
            <label className="field-label" htmlFor="dash-avatar">Profile photo</label>
            <input
              id="dash-avatar"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={avatarSaving}
              onChange={onAvatarChange}
              className="dash-file"
            />
            <p className="dash-photo__help">
              {avatarSaving
                ? "Uploading…"
                : profile.avatarUrl
                  ? "Your photo is live on CIRCLE cards. Square photos crop best."
                  : "No photo yet — your cards show your initials."}
            </p>
          </div>
        </div>

        {avatarError ? (
          <div role="alert" className="dash-form__error">{avatarError}</div>
        ) : null}

        <div className="dash-visibility">
          <div className="dash-visibility__row">
            <div className="min-w-0">
              <p className="dash-visibility__title">Public profile</p>
              <p className="dash-visibility__copy">
                Off keeps your profile to signed-in JAVLIN students. On lets anyone with your profile link
                see your name, college, course, level and the records you mark public.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.isPublic}
              aria-label="Public profile"
              onClick={onToggleVisibility}
              disabled={visibilitySaving}
              className={`dash-switch${profile.isPublic ? " is-on" : ""}`}
            >
              <span />
            </button>
          </div>
          <p className="dash-visibility__status" role="status" aria-live="polite">
            {visibilityError ? (
              <span className="text-brand-red-ink">{visibilityError}</span>
            ) : visibilitySaving ? (
              <span className="inline-flex items-center gap-1.5 text-ink-500">
                <Icon name="loader" className="h-3.5 w-3.5 animate-spin" /> Updating…
              </span>
            ) : profile.isPublic ? (
              <span className="dash-visibility__on">Profile is public — anyone with the link can view it.</span>
            ) : (
              <span className="dash-visibility__off">Profile is private — signed-in JAVLIN students only.</span>
            )}
          </p>
        </div>

        <button type="button" className="dash-btn dash-btn--secondary dash-btn--sm dash-photo__edit" onClick={onEdit}>
          Edit profile details
        </button>
      </section>
    </div>
  );
}
