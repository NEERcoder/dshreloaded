import { useCallback, useEffect, useState } from "react";
import {supabase} from "../lib/supabase";
import SiteShell from "../components/PageShell";
import Icon from "../components/Icon";
import ConnectControl from "../components/circle/ConnectControl";
import ProfileRecordManager from "../components/profile/ProfileRecordManager";
import CollegeLogo from "../components/CollegeLogo";
import "./student.css";
import { EarnedBadgesSection } from "../components/circle/EarnedBadges";
import { getActiveBadges, getPublicStudentBadges } from "../lib/badgesAccess";
import { earnedBadgesForUser, type BadgeRecord } from "../lib/badges";
import {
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
  teamPreview?: StudentProfileRecord;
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

function PreviewShell({children}:React.ComponentProps<typeof SiteShell>){return <>{children}</>;}
export default function StudentProfilePage({ userId,teamPreview }: StudentProfilePageProps) {
  const PageShell=teamPreview ? PreviewShell : SiteShell;
  const { user, loading: authLoading } = useAuth();
  const [manage, setManage] = useState(false);
  const [student, setStudent] = useState<StudentProfileRecord | null>(null);
  const [records, setRecords] = useState<StudentRecord[]>([]);
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [experience, setExperience] = useState<StudentExperience[]>([]);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const profileId = userId.trim().replace(/\/$/, "");
  const [shared,setShared]=useState<{peer:string;room:string}>();
  useEffect(()=>{
    let current=true;
    setShared(undefined);
    if(user && user.id!==profileId)void supabase?.rpc("student_chat",{action:"shared",room:profileId}).then(({data})=>{
      if(current&&typeof data==="string")setShared({peer:profileId,room:data});
    });
    return ()=>{current=false;};
  },[profileId,user?.id]);
  const [connection, setConnection] = useState<ConnectionRef | null>(null);
  /** Name of an accepted peer whose profile is private (approved rule 2). */
  const [peerName, setPeerName] = useState<string | null>(null);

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
    setManage(false);
    setBadges([]);

    if (!profileId) {
      setLoading(false);
      return;
    }

    async function load() {
      const profileResult = teamPreview ? {data:teamPreview,error:null,configured:true} : await getStudentProfile(profileId);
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

      // Records, skills and experience fill in once the profile itself is
      // on screen. RLS gives a visitor only the rows the owner marked public on
      // a public profile — nothing is filtered down here.
      const [recordsResult, skillsResult, experienceResult] = await Promise.all([
        getStudentRecords(profileId),
        getStudentSkills(profileId),
        getStudentExperience(profileId),
      ]);
      if (cancelled) return;
      setRecords((recordsResult.data ?? []).filter((r) => r.isPublic));
      if (recordsResult.error) setRecordsError(recordsResult.error);
      setSkills((skillsResult.data ?? []).filter((r) => r.isPublic));
      setExperience((experienceResult.data ?? []).filter((r) => r.isPublic));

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
  }, [profileId, authLoading, user,teamPreview]);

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
        <div className="container-px py-10 text-center text-sm font-semibold text-ink-500 ">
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
                    `You share an accepted connection, so ${peerName}'s name is visible to you. Their college, course, record and contact details stay private. They can turn on Public profile in their dashboard to open the rest.`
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
        {!teamPreview && <div className="folio-nav">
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
        </div>}
        <article className="student-sheet" aria-labelledby="student-name">
          <header className="student-heading">
            <StudentAvatar src={student.avatarUrl} name={student.fullName} className="student-photo" />
            <div className="student-intro">
              <h1 id="student-name">{student.fullName}</h1>
              {student.headline && <p>{student.headline}</p>}
            </div>
            <div className="student-actions">
              {user&&!isSelf&&(connection?.state==="accepted"||shared?.peer===profileId)&&
                <Link className="student-cta" href={"/messages?room="+(connection?.state==="accepted"?connection.connectionId:shared?.room)}>
                  <Icon name="message"/>{connection?.state==="accepted"?"Message":"Team chat"}
                </Link>}
              {isSelf && teamPreview ? null : isSelf ? <Link href="/dashboard" className="student-cta"><Icon name="pen"/> Edit profile</Link> :
                user ? <ConnectControl key={profileId} peerUserId={profileId} connection={connection}
                  onChanged={reloadConnection} variant="profile" /> :
                <Link href={"/login?next="+encodeURIComponent("/circle/"+profileId)} className="student-cta"
                  aria-label={"Sign in to connect with "+student.fullName}><Icon name="plus"/> Connect</Link>}
            </div>
          </header>
          {manage && isSelf ? <div className="folio-manager"><ProfileRecordManager /></div> : <>
            <section className="student-section student-education" aria-labelledby="education-label">
              <h2 id="education-label">Education</h2>
              <div className="student-study">
                <div>
                  {student.collegeSlug ? <Link className="student-campus" href={"/explore/"+student.collegeSlug}>
                    <CollegeLogo college={{slug:student.collegeSlug,name:student.collegeName}} size={27}/>
                    <strong>{student.collegeName}</strong>
                  </Link> : <strong>{student.collegeName}</strong>}
                  <p>{[student.course,yearLabel(student.yearOfStudy)].filter(Boolean).join(" · ")}</p>
                </div>
                {student.instagramHandle && instagramProfileUrl(student.instagramHandle) && (
                  <a className="student-insta" href={instagramProfileUrl(student.instagramHandle)!} target="_blank" rel="noopener noreferrer">
                    <Icon name="instagram"/> @{student.instagramHandle}
                  </a>
                )}
              </div>
            </section>
            <EarnedBadgesSection key={profileId} badges={badges} />
            {skills.length > 0 && <section className="student-section">
              <h2>Skills</h2>
              <ul className="student-skills">{skills.map(skill=><li key={skill.id}>{skill.name}</li>)}</ul>
            </section>}
            {experience.length > 0 && <section className="student-section">
              <h2>Experience</h2>
              {experience.map(item=><div className="student-role" key={item.id}>
                <strong>{item.role}</strong>
                <p>{[item.organization,item.period,item.location].filter(Boolean).join(" · ")}</p>
                {item.description && <p>{item.description}</p>}
              </div>)}
            </section>}
            {(recordsError || records.length > 0) && <section className="student-section student-records">
              <h2>Achievements &amp; records</h2>
              {recordsError ? <p role="alert">Couldn’t load records. {recordsError}</p> : <StudentRecordList records={records} />}
            </section>}
          </>}
        </article>
      </div>
    </PageShell>
  );
}
