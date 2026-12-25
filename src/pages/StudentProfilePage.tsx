import { useCallback, useEffect, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import ConnectControl from "../components/circle/ConnectControl";
import ProfileRecordManager from "../components/profile/ProfileRecordManager";
import "./student.css";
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
  const [manage, setManage] = useState(false);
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
  // public-only. The owner also sees a public preview until they open Manage records.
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
      setRecords((recordsResult.data ?? []).filter((r) => r.isPublic));
      if (recordsResult.error) setRecordsError(recordsResult.error);
      setSkills((skillsResult.data ?? []).filter((r) => r.isPublic));
      setExperience((experienceResult.data ?? []).filter((r) => r.isPublic));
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
    return getConnectionStatus(profileId).then((result) => {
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
      <div className="folio">
        <div className="folio-nav">
          <Link href="/circle"><Icon name="arrow-left" /> Circle</Link>
          {isSelf && (
            <button type="button" aria-pressed={manage} onClick={() => {
              setManage(!manage);
              if (manage) void getStudentRecords(profileId).then((result) => {
                setRecords(result.data.filter((r) => r.isPublic));
                setRecordsError(result.error);
              });
            }}>
              <Icon name={manage ? "user" : "briefcase"} /> {manage ? "View profile" : "Manage records"}
            </button>
          )}
        </div>
        <header className="folio-hero">
          <svg viewBox="0 0 460 200" aria-hidden="true" fill="none" className="folio-lines">
            <g transform="rotate(-30 230 100)" stroke="#c8e4ff" strokeOpacity=".26">
              {Array.from({length: 10}, (_, i) => <ellipse key={i} cx="220" cy="106" rx={115 + 15*i} ry={33 + i*8} />)}
              <circle cx="263" cy="74" r="8" stroke="white" fill="#ff9032" />
              <circle cx="73" cy="152" r="5" fill="#74ebfb" />
            </g>
          </svg>
          <div className="folio-photo"><StudentAvatar src={student.avatarUrl} name={student.fullName} className="h-full w-full text-2xl" /></div>
          <div className="folio-title">
            <div className="flex flex-wrap items-center gap-2">
              {student.isPublic ? <PublicProfileMark className="!text-blue-100" /> : <small>Private profile</small>}
              <LevelBadge competitions={competitions} />
            </div>
            <h1>{student.fullName}</h1>
            {student.headline && <p>{student.headline}</p>}
          </div>
          <div className="folio-actions">
            {isSelf ? <Link href="/dashboard" className="folio-cta"><Icon name="pen"/> Edit profile</Link> :
              user ? <ConnectControl peerUserId={profileId} connection={connection} onChanged={reloadConnection} /> :
              <Link href={`/login?next=${encodeURIComponent("/circle/"+profileId)}`} className="folio-cta"><Icon name="users"/> Sign in to connect</Link>}
          </div>
        </header>
        {manage && isSelf ? (
          <div className="folio-manager"><ProfileRecordManager /></div>
        ) : (
          <div className="folio-grid">
            <aside>
              <section className="folio-box">
                <h2><Icon name="building"/> Education</h2>
                <strong>{student.collegeName || "College not listed"}</strong>
                <p>{[student.course, student.yearOfStudy && yearLabel(student.yearOfStudy), student.graduationYear && `Class of ${student.graduationYear}`].filter(Boolean).join(" · ")}</p>
                {student.instagramHandle && instagramProfileUrl(student.instagramHandle) && (
                  <a className="folio-social" href={instagramProfileUrl(student.instagramHandle)!} target="_blank" rel="noopener noreferrer">
                    <Icon name="instagram"/> @{student.instagramHandle}<Icon name="external"/>
                  </a>
                )}
              </section>
              <EarnedBadgesSection badges={badges} />
            </aside>
            <div>
              {skills.length > 0 && (
                <section className="folio-box">
                  <h2><Icon name="star"/> Skills <small>{skills.length}</small></h2>
                  <ul className="folio-skills">{skills.map(skill => <li key={skill.id}>{skill.name}</li>)}</ul>
                </section>
              )}
              {experience.length > 0 && (
                <section className="folio-box">
                  <h2><Icon name="briefcase"/> Experience <small>{experience.length}</small></h2>
                  {experience.map((item) => (
                    <div key={item.id} className="folio-role">
                      <strong>{item.role}</strong>
                      <p>{[item.organization, item.period, item.location].filter(Boolean).join(" · ")}</p>
                      {item.description && <p>{item.description}</p>}
                    </div>
                  ))}
                </section>
              )}
              <section className="folio-box folio-records">
                <h2><Icon name="trophy"/> Achievements &amp; records <small>{records.length}</small></h2>
                {recordsError ? <p role="alert">Couldn’t load records. {recordsError}</p> :
                  records.length ? <StudentRecordList records={records} /> : <p>No public records yet.</p>}
                <p className="folio-total"><Icon name="flag" />{competitions} {competitions === 1 ? "competition" : "competitions"} joined</p>
              </section>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}
