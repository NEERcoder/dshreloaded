import { useCallback, useEffect, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import ConnectControl from "../components/circle/ConnectControl";
import ProfileRecordManager from "../components/profile/ProfileRecordManager";
import CollapsibleList from "../components/circle/CollapsibleList";
import { EarnedBadgesSection } from "../components/circle/EarnedBadges";
import { getActiveBadges, getPublicStudentBadges } from "../lib/badgesAccess";
import { earnedBadgesForUser, type BadgeRecord } from "../lib/badges";
import {
  LevelBadge,
  PublicProfileMark,
  StudentAvatar,
  StudentRecordList,
  yearLabel,
} from "../components/circle/StudentCard";
import { Link } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import {
  getConnectedPeerNames,
  getConnectionStatus,
  getStudentExperience,
  getStudentLevel,
  getStudentProfile,
  getStudentRecords,
  getStudentSkills,
  instagramProfileUrl,
  type ConnectionRef,
  type StudentExperience,
  type StudentProfileRecord,
  type StudentRecord,
  type StudentSkill,
} from "../lib/dataAccess";

type StudentProfilePageProps = {
  userId: string;
};

/** Shared shell for the three honest outcomes: private, missing, failed. */
function ProfileNotice({
  icon,
  title,
  description,
  children,
}: {
  icon: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-xl card border-dashed p-8 sm:p-10 text-center bg-white">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
        <Icon name={icon} className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-lg font-extrabold text-ink-900">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-500">{description}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}

export default function StudentProfilePage({ userId }: StudentProfilePageProps) {
  const { user, loading: authLoading } = useAuth();
  const [student, setStudent] = useState<StudentProfileRecord | null>(null);
  const [records, setRecords] = useState<StudentRecord[]>([]);
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [experience, setExperience] = useState<StudentExperience[]>([]);
  const [competitions, setCompetitions] = useState(0);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionRef | null>(null);
  /** Name of an accepted peer whose profile is private (approved rule 2). */
  const [peerName, setPeerName] = useState<string | null>(null);

  const profileId = userId.trim().replace(/\/$/, "");
  const isSelf = Boolean(user && user.id === profileId);

  // Reads run for signed-out visitors too. RLS decides what they get: a null
  // profile means the owner has not made it public, and records come back
  // public-only. Nothing here filters private data on the client.
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setRecordsError(null);
    setStudent(null);
    setPeerName(null);
    setRecords([]);
    setSkills([]);
    setExperience([]);
    setCompetitions(0);
    setBadges([]);

    if (!profileId) {
      setLoading(false);
      return;
    }

    async function load() {
      const profileResult = await getStudentProfile(profileId);
      if (cancelled) return;
      if (profileResult.error) {
        setError(profileResult.error);
        setLoading(false);
        return;
      }

      const found = profileResult.data;
      if (!found && !profileResult.configured) {
        // No database connection at all — not the same as "the owner kept this
        // profile private", so don't claim that.
        setError("Student profiles aren't connected to the database yet.");
        setLoading(false);
        return;
      }
      setStudent(found);
      if (!found && user && !isSelf) {
        // Rule 2: an accepted connection is told the peer's name even when the
        // row itself stays invisible. Fetched only in that case, so a public
        // profile or a stranger costs nothing extra.
        const names = await getConnectedPeerNames();
        if (!cancelled) setPeerName(names[profileId] ?? null);
      }
      setLoading(false);
      if (!found) return;

      // Records, skills, experience and level fill in once the profile itself is
      // on screen. RLS gives a visitor only the rows the owner marked public on
      // a public profile — nothing is filtered down here.
      const [recordsResult, levelResult, skillsResult, experienceResult] = await Promise.all([
        getStudentRecords(profileId),
        getStudentLevel(profileId),
        getStudentSkills(profileId),
        getStudentExperience(profileId),
      ]);
      if (cancelled) return;
      setRecords(recordsResult.data ?? []);
      if (recordsResult.error) setRecordsError(recordsResult.error);
      setSkills(skillsResult.data ?? []);
      setExperience(experienceResult.data ?? []);
      setCompetitions(levelResult.data ?? 0);

      const badgeResult = await getActiveBadges();
      if (cancelled) return;
      const active = badgeResult.status === "ok" ? badgeResult.badges : [];
      if (active.length === 0) {
        setBadges([]);
        return;
      }
      const earned = await getPublicStudentBadges([profileId]);
      if (cancelled) return;
      setBadges(
        earned.status === "ok" ? earnedBadgesForUser(active, earned.byUser[profileId] ?? []) : []
      );
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [profileId, authLoading, user]);

  // The relationship is only ever read for someone else's profile, and always
  // re-read after an action so both students see the same state.
  const reloadConnection = useCallback(() => {
    if (!user || user.id === profileId) {
      setConnection(null);
      return;
    }
    getConnectionStatus(profileId).then((result) => {
      setConnection(result.data);
    });
  }, [user, profileId]);

  useEffect(() => {
    reloadConnection();
  }, [reloadConnection]);

  if (authLoading || loading) {
    return (
      <PageShell title="Student profile | JAVLIN" backgroundPreset="directory">
        <div className="container-px py-10 text-center text-sm font-semibold text-ink-500 animate-pulse">
          Loading profile…
        </div>
      </PageShell>
    );
  }

  if (error) {
    return (
      <PageShell title="Student profile | JAVLIN" backgroundPreset="directory">
        <div className="container-px py-16">
          <ProfileNotice
            icon="alert-triangle"
            title="We couldn't load this profile"
            description={error}
          >
            <Link href="/circle" className="btn-secondary">
              Back to CIRCLE
            </Link>
          </ProfileNotice>
        </div>
      </PageShell>
    );
  }

  if (!student) {
    return (
      <PageShell
        title={isSelf ? "Your CIRCLE profile | JAVLIN" : "Private profile | JAVLIN"}
        backgroundPreset="directory"
      >
        <div className="container-px py-16">
          {isSelf ? (
            <ProfileNotice
              icon="user"
              title="Your profile isn't on CIRCLE yet"
              description="CIRCLE profiles are generated from your JAVLIN profile. Add your details and you'll appear in the directory straight away."
            >
              <Link href="/dashboard" className="btn-primary">
                Complete My Profile
              </Link>
            </ProfileNotice>
          ) : !profileId ? (
            <ProfileNotice
              icon="search"
              title="No profile at this address"
              description="This link doesn't point at a student profile. Browse CIRCLE to find the right person."
            >
              <Link href="/circle" className="btn-secondary">
                Back to CIRCLE
              </Link>
            </ProfileNotice>
          ) : (
            <ProfileNotice
              icon="user"
              title={peerName ? `${peerName}'s profile is private` : "This profile is private"}
              description={
                peerName
                  ? // Rule 2 grants exactly one field, so the copy names it
                    // rather than implying a fuller relationship exists.
                    `You share an accepted connection, so ${peerName}'s name is visible to you. Nothing else is — not their college, course, record or contact details. They can turn on Public profile in their dashboard to open the rest.`
                  : "This student hasn't opened their profile to visitors. It stays invisible to other students until they turn on Public profile in their dashboard; an accepted connection can see their name only."
              }
            >
              {!user && (
                <Link href="/login" className="btn-primary">
                  Sign in
                </Link>
              )}
              <Link href="/circle" className="btn-secondary">
                Back to CIRCLE
              </Link>
            </ProfileNotice>
          )}
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      title={`${student.fullName} | JAVLIN CIRCLE`}
      description={`${student.fullName}, ${student.course} at ${student.collegeName || "JAVLIN"}`}
      backgroundPreset="directory"
    >
      <div className="container-px py-10 sm:py-14 max-w-2xl mx-auto">
        <Link
          href="/circle"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-blue hover:text-brand-blue-dark"
        >
          <Icon name="arrow-left" className="h-4 w-4" /> Back to CIRCLE
        </Link>

        <div className="mt-6 animate-fade-up">
          <p className="eyebrow">CIRCLE PROFILE</p>
          <div className="mt-4 flex items-start gap-4">
            <StudentAvatar
              src={student.avatarUrl}
              name={student.fullName}
              className="h-16 w-16 text-xl ring-2 ring-white"
            />
            <div className="min-w-0">
              <h1 className="page-title font-display">
                {student.fullName}
              </h1>
              {student.headline && (
                <p className="mt-1 text-sm font-medium text-ink-700">{student.headline}</p>
              )}
              <p className="mt-1 text-sm font-semibold text-ink-500">
                {student.course}
                {student.yearOfStudy ? ` · ${yearLabel(student.yearOfStudy)}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <LevelBadge competitions={competitions} />
                {student.isPublic && <PublicProfileMark />}
                {isSelf && (
                  <span className="rounded-full bg-brand-red-soft px-2 py-0.5 text-[11px] font-bold text-brand-red-ink">
                    This is you
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 card p-6 bg-white shadow-card border border-surface-border">
          <h2 className="text-base font-extrabold text-ink-900">Education</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="field-label">College</dt>
              <dd className="mt-1 text-sm font-semibold text-ink-900">
                {student.collegeName || "Not listed"}
              </dd>
            </div>
            <div>
              <dt className="field-label">Course</dt>
              <dd className="mt-1 text-sm font-semibold text-ink-900">{student.course || "Not listed"}</dd>
            </div>
            <div>
              <dt className="field-label">Graduation</dt>
              <dd className="mt-1 text-sm font-semibold text-ink-900">
                {student.graduationYear || "Not listed"}
              </dd>
            </div>
          </dl>

          {student.instagramHandle && (
            <div className="mt-5 flex items-center gap-2 border-t border-surface-border pt-4">
              <span className="icon-well h-8 w-8">
                <Icon name="instagram" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="field-label">Instagram</p>
                <a
                  href={instagramProfileUrl(student.instagramHandle) ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-brand-blue hover:text-brand-blue-dark"
                >
                  @{student.instagramHandle}
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Skills and work history, folded exactly as they are on the owner's own
            CIRCLE card. A visitor gets no × control — `onRemove` is what makes a
            row editable, and it is deliberately not passed here. The section
            only appears when there is something to show, so a profile with
            neither grows no empty card. */}
        {(skills.length > 0 || experience.length > 0) && (
          <section className="mt-6 card p-6 bg-white shadow-card border border-surface-border">
            <h2 className="text-base font-extrabold text-ink-900">Skills &amp; experience</h2>
            {skills.length > 0 && (
              <CollapsibleList
                label="Skills"
                icon="star"
                variant="view"
                items={skills.map((skill) => ({ id: skill.id, primary: skill.name }))}
              />
            )}
            {experience.length > 0 && (
              <CollapsibleList
                label="Experience"
                icon="briefcase"
                variant="view"
                items={experience.map((entry) => ({
                  id: entry.id,
                  primary: entry.role,
                  secondary: entry.organization || entry.period || undefined,
                }))}
              />
            )}
          </section>
        )}

        <EarnedBadgesSection badges={badges} />

        {/* RECORDS — RLS already limits this to public records of a public profile. */}
        <section className="mt-6 card p-6 bg-white shadow-card border border-surface-border">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-extrabold text-ink-900">Achievements &amp; record</h2>
            <p className="text-xs font-bold text-ink-500">{records.length} listed</p>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-ink-500">
            Internships, projects, fellowships and achievements this student has chosen to record.
          </p>

          {recordsError ? (
            <p role="alert" className="mt-4 text-xs font-bold text-brand-red-ink">
              We couldn't load these records. {recordsError}
            </p>
          ) : records.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-surface-border bg-surface-soft/60 p-5 text-center text-xs font-semibold text-ink-500">
              {isSelf
                ? "Nothing recorded yet — add your first internship, project or award on your profile."
                : "No public records yet."}
            </p>
          ) : (
            <div className="mt-5">
              <StudentRecordList records={records} showPrivacyFlag={isSelf} />
            </div>
          )}
        </section>

        {isSelf ? (
          <>
            <div className="mt-6 card p-6 bg-white shadow-card border border-surface-border">
              <h2 className="text-base font-extrabold text-ink-900">Manage your profile</h2>
              <p className="mt-1 text-sm text-ink-500">
                Your CIRCLE profile is generated from your JAVLIN profile — edit it in one place and CIRCLE updates.
                Records you mark as public show up above.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/dashboard" className="btn-primary">
                  Edit Profile
                </Link>
              </div>
            </div>
            {/* The former MARK workspace — competitions, personal records and the
                ranking tier — now lives inside the profile. */}
            <ProfileRecordManager />
          </>
        ) : (
          <div className="mt-6 card p-6 bg-white shadow-card border border-surface-border">
            <h2 className="text-base font-extrabold text-ink-900">Connection</h2>
            <div className="mt-3">
              {user ? (
                <ConnectControl peerUserId={profileId} connection={connection} onChanged={reloadConnection} />
              ) : (
                <p className="text-sm leading-relaxed text-ink-500">
                  Connections are student-to-student. Sign in to ask this student to connect.
                </p>
              )}
            </div>
            <p className="mt-4 text-xs font-semibold text-ink-500">
              Interested in working together? Team up for a competition on CREW.
            </p>
          </div>
        )}
      </div>
    </PageShell>
  );
}
