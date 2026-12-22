import { FormEvent, useEffect, useMemo, useState, type ChangeEvent } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import { useUnreadNotificationCount } from "../components/NotificationBell";
import { useAuth } from "../context/AuthContext";
import { Link, useLocation } from "../lib/router";
import DashboardTabs, { type DashboardTab, type DashboardTabId } from "../components/dashboard/DashboardTabs";
import CompetitionPreview from "../components/dashboard/CompetitionPreview";
import ProfileStrength from "../components/dashboard/ProfileStrength";
import ProfileEditor from "../components/dashboard/ProfileEditor";
import ProfileSummary from "../components/dashboard/ProfileSummary";
import SavedListingsPanel, { type SavedListingView } from "../components/dashboard/SavedListingsPanel";
import BadgesPanel, { type BadgesPanelState } from "../components/dashboard/BadgesPanel";
import {
  getColleges,
  getCurrentUserProfile,
  createProfile,
  updateProfile,
  getMyCompetitionTeams,
  getMyCompetitionRegistrations,
  getOpportunityById,
  getStudentRecords,
  getConnectionSummary,
  setProfileVisibility,
  uploadStudentAvatar,
  normalizeInstagramHandle,
  normalizePhoneNumber,
  validateHeadline,
  normalizeHeadline,
  type CollegeRecord,
  type ProfileRecord,
  type ProfileInput,
  type CompetitionTeamRecord,
  type MyCompetitionRegistrationSummary,
  type ConnectionSummary,
  type OpportunityRecord,
} from "../lib/dataAccess";
import { listMyApplications, type ApplicationRecord } from "../lib/applicationAccess";
import { getActiveBadges } from "../lib/badgesAccess";
import { countEarnedBadges, evaluateBadges, type BadgeRecord, type BadgeStats } from "../lib/badges";
import { deadlineInstant, formatDeadlineCountdown } from "../lib/deadline";
import { useDeadlineNow } from "../hooks/useDeadlineNow";
import { useSavedListings } from "../hooks/useSavedListings";
import { profileCompletion } from "../lib/profileCompletion";
import {
  applicationPill,
  awaitingResult,
  buildDashboardSteps,
  monogramFor,
  monogramTone,
  pickNextDeadline,
  registrationStatus,
  summarizeSteps,
  type DashboardStep,
} from "../lib/dashboard";
import { blankDashboardForm, formFromProfile, type DashboardFormState } from "../lib/dashboardForm";

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function formatShortDate(instant: number): string {
  return DATE_FORMAT.format(instant);
}

function submittedLabel(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "Applied";
  return `Applied ${formatShortDate(time)}`;
}

/** Shimmer placeholders shaped like the three compact previews that replace them. */
function PreviewSkeletons() {
  return (
    <div className="dash-tiles" aria-busy="true" aria-label="Loading competition entries">
      {[0, 1, 2].map((n) => (
        <div key={n} className="dash-tile dash-tile--skeleton">
          <div className="dash-tile__top">
            <div className="dash-skel" style={{ width: 36, height: 36, borderRadius: 8 }} />
            <div className="dash-skel" style={{ width: 70, height: 22, borderRadius: 999, marginLeft: "auto" }} />
          </div>
          <div className="dash-skel" style={{ width: "76%", height: 14 }} />
          <div className="dash-skel" style={{ width: "52%", height: 11 }} />
          <div className="dash-tile__foot">
            <div className="dash-skel" style={{ width: 92, height: 12 }} />
            <div className="dash-skel" style={{ width: 50, height: 12 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function DashboardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="dash-empty dash-empty--error" role="alert">
      <span className="dash-empty__icon" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v5M12 16.5v.5" />
        </svg>
      </span>
      <b>We couldn't load this section</b>
      <p>{message}</p>
      <button type="button" className="dash-btn dash-btn--secondary dash-btn--sm" onClick={onRetry}>Retry</button>
    </div>
  );
}

function EmptyBox({
  icon,
  title,
  copy,
  ctaHref,
  ctaLabel,
}: {
  icon: "bookmark" | "trophy" | "briefcase" | "team";
  title: string;
  copy: string;
  ctaHref: string;
  ctaLabel: string;
}) {
  const paths: Record<string, string> = {
    bookmark: "M6 4h12v17l-6-4-6 4z",
    trophy: "M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H5.5V7a2.6 2.6 0 0 0 2.6 2.6M16 5.5h2.5V7a2.6 2.6 0 0 1-2.6 2.6M12 13v3.5M8.5 20h7",
    briefcase: "M3 7.5h18v13H3zM8.5 7.5V6a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 6v1.5M3 13h18",
    team: "M9 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM17 9.5a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM2.5 20.5c0-3.3 2.8-5.7 6.5-5.7s6.5 2.4 6.5 5.7",
  };
  return (
    <div className="dash-empty">
      <span className="dash-empty__icon" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={paths[icon]} />
        </svg>
      </span>
      <b>{title}</b>
      <p>{copy}</p>
      <Link href={ctaHref} className="dash-btn dash-btn--primary dash-btn--sm">{ctaLabel}</Link>
    </div>
  );
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { navigate } = useLocation();
  const unreadNotifications = useUnreadNotificationCount();

  const currentYear = new Date().getFullYear();
  const graduationYearOptions = useMemo(
    () => Array.from({ length: 8 }, (_, i) => currentYear + i),
    [currentYear]
  );

  const [dataLoading, setDataLoading] = useState(true);
  const [colleges, setColleges] = useState<CollegeRecord[]>([]);
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [myTeams, setMyTeams] = useState<CompetitionTeamRecord[]>([]);
  const [, setTeamOpportunities] = useState<Record<string, OpportunityRecord>>({});
  const [myRegistrations, setMyRegistrations] = useState<MyCompetitionRegistrationSummary[]>([]);
  const [registrationsError, setRegistrationsError] = useState<string | null>(null);
  const [connectionSummary, setConnectionSummary] = useState<ConnectionSummary | null>(null);
  // Student-record summary: null count means "not loaded / failed", never 0.
  const [recordsCount, setRecordsCount] = useState<number | null>(null);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);
  const [applicationsLoading, setApplicationsLoading] = useState(true);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [badgesState, setBadgesState] = useState<BadgesPanelState>("loading");
  const [badgesError, setBadgesError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [form, setForm] = useState<DashboardFormState>(blankDashboardForm);
  /** Inline error for the required headline, shown under the field itself. */
  const [headlineError, setHeadlineError] = useState<string | null>(null);

  // Privacy + avatar are owner-controlled and separate from the profile form.
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DashboardTabId>("overview");
  const { ids: savedIds, toggle: toggleSaved } = useSavedListings();
  const [savedItems, setSavedItems] = useState<SavedListingView[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedRetry, setSavedRetry] = useState(0);

  const now = useDeadlineNow();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { replace: true });
    }
  }, [authLoading, user, navigate]);

  async function loadData() {
    setDataLoading(true);
    setLoadError(null);
    setRecordsError(null);
    const uid = user?.id;
    const [collegesResult, profileResult, teamsResult, connectionsResult, recordsResult, registrationsResult, applicationsResult, badgesResult] = await Promise.all([
      getColleges(),
      getCurrentUserProfile(),
      getMyCompetitionTeams(),
      getConnectionSummary(),
      uid
        ? getStudentRecords(uid)
        : Promise.resolve({ data: [], error: "No active session.", configured: false }),
      getMyCompetitionRegistrations(),
      listMyApplications(),
      getActiveBadges(),
    ]);

    if (badgesResult.status === "ok") {
      setBadges(badgesResult.badges);
      setBadgesState("ready");
      setBadgesError(null);
    } else {
      setBadges([]);
      setBadgesState(badgesResult.status);
      setBadgesError(badgesResult.error);
    }
    setColleges(collegesResult.data);
    const teams = teamsResult.data ?? [];
    setMyTeams(teams);

    // Enrich each team with its competition's organizer + deadline. Team
    // membership is not a registration, so this stays a "teams" view; the
    // organizer/deadline come from the linked opportunity when RLS allows it.
    const competitionIds = Array.from(new Set(teams.map((team) => team.competitionId)));
    const oppResults = await Promise.all(competitionIds.map((id) => getOpportunityById(id)));
    const oppMap: Record<string, OpportunityRecord> = {};
    oppResults.forEach((result, index) => {
      if (result.data) oppMap[competitionIds[index]] = result.data;
    });
    setTeamOpportunities(oppMap);

    // Registrations are read straight from competition_registrations under RLS.
    // A failure (e.g. migration 013 not applied on this project) is surfaced as
    // an "unavailable" state, never as a fake empty list presented as success.
    if (registrationsResult.error) {
      setMyRegistrations([]);
      setRegistrationsError(registrationsResult.error);
    } else {
      setMyRegistrations(registrationsResult.data);
      setRegistrationsError(null);
    }

    // Applications are optional context: an unavailable backend leaves the
    // card in an error state instead of failing the whole dashboard.
    if (applicationsResult.error) {
      setApplications([]);
      setApplicationsError(applicationsResult.error);
    } else {
      setApplications(applicationsResult.data);
      setApplicationsError(null);
    }
    setApplicationsLoading(false);

    // Records: only a real, configured read yields a number. A failure or an
    // unavailable backend surfaces as an error/retry, never a silent zero.
    if (recordsResult.error || !recordsResult.configured) {
      setRecordsCount(null);
      setRecordsError(recordsResult.error ?? "We couldn't load your records.");
    } else {
      setRecordsCount(recordsResult.data.length);
    }

    // Connections are optional context: if the backend can't answer, the
    // dashboard renders without the section instead of failing.
    setConnectionSummary(
      connectionsResult.error || !connectionsResult.configured ? null : connectionsResult.data
    );

    if (profileResult.error) {
      setLoadError(profileResult.error);
    } else if (profileResult.data) {
      const p = profileResult.data;
      setProfile(p);
      setForm(formFromProfile(p));
      setEditing(false);
    } else {
      // No profile row yet — most likely the profile-creation step during
      // signup didn't complete. Drop the student straight into the form
      // so they can finish setting up their account.
      setProfile(null);
      setForm(blankDashboardForm);
      setEditing(true);
    }
    setDataLoading(false);
  }

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  // Saved IDs live in localStorage; the titles and deadlines come from the
  // opportunities table, one lookup per saved ID.
  useEffect(() => {
    let alive = true;
    if (savedIds.length === 0) {
      setSavedItems([]);
      setSavedLoading(false);
      setSavedError(null);
      return;
    }
    setSavedLoading(true);
    setSavedError(null);
    Promise.all(savedIds.map((id) => getOpportunityById(id)))
      .then((results) => {
        if (!alive) return;
        let failed = false;
        const items: SavedListingView[] = results.map((result, index) => {
          const id = savedIds[index];
          if (result.error) {
            failed = true;
            return { id, title: null, organization: null, deadline: null, deadlineAt: null, missing: false };
          }
          if (result.data) {
            return {
              id,
              title: result.data.title,
              organization: result.data.organization,
              deadline: result.data.deadline ?? null,
              deadlineAt: result.data.deadlineAt ?? null,
              missing: false,
            };
          }
          return { id, title: null, organization: null, deadline: null, deadlineAt: null, missing: true };
        });
        setSavedItems(items);
        setSavedError(failed ? "Some saved opportunities couldn't be loaded." : null);
        setSavedLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setSavedError("We couldn't load your saved opportunities.");
        setSavedLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [savedIds, savedRetry]);

  function validateForm(): string | null {
    if (form.fullName.trim().length < 2) return "Full name must be at least 2 characters.";
    if (!form.collegeId) return "Please select your college.";
    if (!form.course.trim()) return "Please enter your course.";

    const yos = Number(form.yearOfStudy);
    if (!form.yearOfStudy || Number.isNaN(yos) || yos < 1 || yos > 6) {
      return "Year of study must be between 1 and 6.";
    }

    const gradYear = Number(form.graduationYear);
    if (!form.graduationYear || Number.isNaN(gradYear) || gradYear < currentYear) {
      return `Graduation year must be ${currentYear} or later.`;
    }

    if (!form.gender) return "Please select a gender.";

    const headlineValidation = validateHeadline(form.headline);
    if (headlineValidation) {
      setHeadlineError(headlineValidation);
      return headlineValidation;
    }
    // Required from here on: this is the profile-completion/edit flow, not
    // sign-up. The field is the one line other students read on the profile.
    if (!normalizeHeadline(form.headline)) {
      const message = "Add a headline — it is the one line shown on your public profile.";
      setHeadlineError(message);
      return message;
    }
    setHeadlineError(null);

    if (form.instagramHandle.trim() && !normalizeInstagramHandle(form.instagramHandle)) {
      return "Instagram should be just your username, like neer_singh — no @ and no link.";
    }
    if (form.phone.trim() && !normalizePhoneNumber(form.phone)) {
      return "Enter a valid phone number, or leave it blank.";
    }
    return null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);

    const validationError = validateForm();
    if (validationError) {
      setSaveError(validationError);
      return;
    }

    setSaving(true);

    // Only ever the fields the student is allowed to change — user_id is
    // never part of this payload and cannot be supplied from this form.
    const input: ProfileInput = {
      fullName: form.fullName.trim(),
      collegeId: form.collegeId,
      course: form.course.trim(),
      yearOfStudy: Number(form.yearOfStudy),
      graduationYear: Number(form.graduationYear),
      gender: form.gender,
      headline: form.headline,
      instagramHandle: form.instagramHandle,
      phone: form.phone,
    };

    const result = profile ? await updateProfile(input) : await createProfile(input);

    if (result.error || !result.data) {
      setSaveError(
        result.error || (profile ? "We couldn't save your changes." : "We couldn't create your profile.")
      );
      setSaving(false);
      return;
    }

    setProfile(result.data);
    setEditing(false);
    setSaving(false);
    setSaveSuccess(true);
    setActiveTab("overview");
  }

  function startEdit() {
    if (profile) {
      setForm(formFromProfile(profile));
    }
    setSaveError(null);
    setSaveSuccess(false);
    setEditing(true);
    setActiveTab("overview");
  }

  function cancelEdit() {
    if (!profile) return; // nothing to cancel back to — profile must be created first
    setForm(formFromProfile(profile));
    setSaveError(null);
    setEditing(false);
  }

  async function toggleVisibility() {
    if (!profile) return;
    const next = !profile.isPublic;
    setVisibilitySaving(true);
    setVisibilityError(null);
    const result = await setProfileVisibility(next);
    setVisibilitySaving(false);
    if (result.error) {
      setVisibilityError(result.error);
      return;
    }
    // Written back from what the owner asked for — the column is the only one
    // this control touches.
    setProfile({ ...profile, isPublic: next });
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // let the same file be picked again after a failure
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarError("Choose an image file — PNG, JPG or WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("Keep your photo under 2 MB.");
      return;
    }

    const preview = URL.createObjectURL(file);
    setAvatarPreview(preview);
    setAvatarError(null);
    setAvatarSaving(true);

    const result = await uploadStudentAvatar(file);
    setAvatarSaving(false);
    setAvatarPreview(null);
    URL.revokeObjectURL(preview);

    const url = result.data;
    if (result.error || !url) {
      setAvatarError(result.error ?? "We couldn't upload that photo.");
      return;
    }
    setProfile((current) => (current ? { ...current, avatarUrl: url } : current));
  }

  const selectedCollege = useMemo(
    () => colleges.find((c) => c.id === (profile?.collegeId || form.collegeId)) || null,
    [colleges, profile?.collegeId, form.collegeId]
  );

  const teamByCompetition = useMemo(() => {
    const map: Record<string, CompetitionTeamRecord> = {};
    for (const team of myTeams) {
      if (!map[team.competitionId]) map[team.competitionId] = team;
    }
    return map;
  }, [myTeams]);

  const completion = useMemo(
    () => profileCompletion(profile, Boolean(selectedCollege)),
    [profile, selectedCollege]
  );

  const steps = useMemo(
    () =>
      buildDashboardSteps({
        profile,
        missingFields: completion.missing,
        hasPhoto: Boolean(profile?.avatarUrl),
        entryCount: myRegistrations.length,
        recordsCount,
      }),
    [profile, completion.missing, myRegistrations.length, recordsCount]
  );

  const strength = useMemo(() => summarizeSteps(steps), [steps]);

  const nextDeadline = useMemo(() => pickNextDeadline(myRegistrations, now), [myRegistrations, now]);
  const resultsWaiting = useMemo(() => awaitingResult(myRegistrations, now), [myRegistrations, now]);
  const closingSoonCount = useMemo(
    () =>
      myRegistrations.filter((reg) => {
        const instant = deadlineInstant(reg.deadlineAt, reg.deadline);
        if (instant === null) return false;
        const tone = formatDeadlineCountdown(instant, now).tone;
        return tone === "soon" || tone === "urgent";
      }).length,
    [myRegistrations, now]
  );

  const pendingSteps = steps.filter((step) => !step.done);

  const badgeStats: BadgeStats = useMemo(
    () => ({
      competitions: myRegistrations.length,
      connections: connectionSummary?.connections ?? 0,
      internships_applied: applications.length,
      records: recordsCount ?? 0,
    }),
    [myRegistrations.length, connectionSummary, applications.length, recordsCount]
  );
  const evaluatedBadges = useMemo(() => evaluateBadges(badges, badgeStats), [badges, badgeStats]);
  const earnedBadgeCount = countEarnedBadges(evaluatedBadges);

  const entriesCount = myRegistrations.length + applications.length;
  const tabs: DashboardTab[] = [
    { id: "overview", label: "Overview" },
    { id: "entries", label: "Entries", count: entriesCount },
    { id: "saved", label: "Saved", count: savedIds.length },
    { id: "results", label: "Results", count: resultsWaiting.length },
    { id: "badges", label: "Badges", count: earnedBadgeCount },
  ];

  function handleStepAction(action: DashboardStep["action"]) {
    if (action === "edit") {
      startEdit();
      return;
    }
    if (action === "records") {
      navigate(user ? `/circle/${user.id}` : "/circle");
      return;
    }
    navigate("/field");
  }

  function removeSaved(id: string) {
    setSavedItems((current) => current.filter((item) => item.id !== id));
    toggleSaved(id);
  }

  // Auth still resolving, or we're about to redirect a logged-out visitor.
  if (authLoading || !user) {
    return (
      <PageShell title="Dashboard | JAVLIN" backgroundPreset="explore">
        <div className="dash">
          <div className="dash__inner">
            <div className="dash-boot" role="status" aria-live="polite">
              <span className="dash-boot__spinner" aria-hidden="true" />
              Loading your dashboard…
            </div>
          </div>
        </div>
      </PageShell>
    );
  }

  const displayName = profile?.fullName?.trim().split(/\s+/)[0] || "there";
  const headlineSub = profile
    ? [selectedCollege?.name, profile.course].filter(Boolean).join(" · ") || "Add your college and course"
    : "Add your college and course";

  const deadlineCountdown = nextDeadline ? formatDeadlineCountdown(nextDeadline.instant, now) : null;

  const circleSignal =
    connectionSummary && connectionSummary.incomingPending > 0
      ? {
          k: "Circle",
          v: `${connectionSummary.incomingPending} ${connectionSummary.incomingPending === 1 ? "request" : "requests"} waiting`,
          m: "Tap to review",
          tone: "blue" as const,
          href: "/circle/connections",
        }
      : unreadNotifications > 0
        ? {
            k: "Notifications",
            v: `${unreadNotifications} unread ${unreadNotifications === 1 ? "update" : "updates"}`,
            m: "Open notifications",
            tone: "grey" as const,
            href: "/notifications",
          }
        : {
            k: "Circle",
            v: connectionSummary ? `${connectionSummary.connections} ${connectionSummary.connections === 1 ? "connection" : "connections"}` : "Meet students on CIRCLE",
            m: connectionSummary ? "Open Circle" : "Find your people",
            tone: "grey" as const,
            href: "/circle",
          };

  return (
    <PageShell title="Dashboard | JAVLIN" backgroundPreset="explore">
      <div className="dash">
        <div className="dash__inner">
          {dataLoading && !profile && !loadError ? (
            <div className="dash-boot" role="status" aria-live="polite">
              <span className="dash-boot__spinner" aria-hidden="true" />
              Loading your dashboard…
            </div>
          ) : loadError ? (
            <div className="dash-card">
              <DashboardError message={loadError} onRetry={loadData} />
            </div>
          ) : !profile ? (
            <ProfileEditor
              profile={null}
              form={form}
              setForm={setForm}
              setHeadlineError={setHeadlineError}
              colleges={colleges}
              graduationYearOptions={graduationYearOptions}
              saving={saving}
              saveError={saveError}
              headlineError={headlineError}
              onSubmit={save}
              onCancel={cancelEdit}
            />
          ) : (
            <>
              <header className="dash-deck">
                <div className="dash-deck__grid" aria-hidden="true" />
                <div className="dash-deck__glow" aria-hidden="true" />
                <div className="dash-deck__top">
                  <div className="dash-deck__copy">
                    <p className="dash-eyebrow">
                      <span className="dash-deck__pulse" aria-hidden="true" />
                      Your dashboard
                    </p>
                    <h1 className="dash-title">
                      Hey, {displayName}<span className="dash-title__dot">.</span>
                    </h1>
                    <p className="dash-sub">
                      <span>{headlineSub}</span>
                      {closingSoonCount > 0 ? (
                        <span className="dash-deck__alert">
                          <i aria-hidden="true" />
                          {closingSoonCount} closing soon
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="dash-head__actions">
                    <button type="button" className="dash-btn dash-btn--secondary" onClick={startEdit}>
                      Edit profile
                    </button>
                    <Link href={`/circle/${profile.userId}`} className="dash-btn dash-btn--primary">
                      View profile
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M7 17 17 7M8 7h9v9" />
                      </svg>
                    </Link>
                  </div>
                </div>
                <div className="dash-deck__stats" role="group" aria-label="At a glance">
                  <button
                    type="button"
                    className="dash-deck__stat dash-deck__stat--orange"
                    onClick={() => setActiveTab("entries")}
                  >
                    <span>Entries</span>
                    <b>{dataLoading ? "—" : myRegistrations.length}</b>
                    <em>{closingSoonCount > 0 ? `${closingSoonCount} closing soon` : "Open entries"}</em>
                  </button>
                  <Link href="/applications" className="dash-deck__stat dash-deck__stat--blue">
                    <span>Applications</span>
                    <b>{applicationsLoading ? "—" : applications.length}</b>
                    <em>{applicationsError ? "Unavailable" : "Track status"}</em>
                  </Link>
                  <button
                    type="button"
                    className="dash-deck__stat dash-deck__stat--green"
                    onClick={() => setActiveTab("saved")}
                  >
                    <span>Saved</span>
                    <b>{savedLoading ? "—" : savedItems.length}</b>
                    <em>{savedError ? "Unavailable" : "For later"}</em>
                  </button>
                  <button
                    type="button"
                    className="dash-deck__stat dash-deck__stat--violet"
                    onClick={startEdit}
                  >
                    <span>Profile</span>
                    <b>{strength.percent}%</b>
                    <em>{pendingSteps.length === 0 ? "All set" : `${pendingSteps.length} left`}</em>
                  </button>
                </div>
              </header>

              <DashboardTabs tabs={tabs} active={activeTab} onChange={setActiveTab} />

              {activeTab === "overview" ? (
                <div className="dash-panel" role="tabpanel" id="dash-panel-overview" aria-labelledby="dash-tab-overview" key="overview">
                  {editing ? (
                    <ProfileEditor
                      profile={profile}
                      form={form}
                      setForm={setForm}
                      setHeadlineError={setHeadlineError}
                      colleges={colleges}
                      graduationYearOptions={graduationYearOptions}
                      saving={saving}
                      saveError={saveError}
                      headlineError={headlineError}
                      onSubmit={save}
                      onCancel={cancelEdit}
                    />
                  ) : (
                    <div className="dash-stack">
                      <section className="dash-card dash-signals" aria-label="What needs your attention">
                        {nextDeadline && deadlineCountdown ? (
                          <button type="button" className="dash-signal" onClick={() => setActiveTab("entries")}>
                            <span className="dash-signal__icon dash-signal__icon--orange" aria-hidden="true">
                              <Icon name="calendar" className="h-5 w-5" />
                            </span>
                            <span className="dash-signal__body">
                              <span className="dash-signal__k">Next deadline</span>
                              <span className="dash-signal__v">{nextDeadline.title}</span>
                              <span className="dash-signal__m">
                                {deadlineCountdown.text} · {formatShortDate(nextDeadline.instant)}
                              </span>
                            </span>
                          </button>
                        ) : (
                          <Link href="/field" className="dash-signal">
                            <span className="dash-signal__icon dash-signal__icon--orange" aria-hidden="true">
                              <Icon name="calendar" className="h-5 w-5" />
                            </span>
                            <span className="dash-signal__body">
                              <span className="dash-signal__k">Next deadline</span>
                              <span className="dash-signal__v">No open deadline</span>
                              <span className="dash-signal__m">Browse FIELD</span>
                            </span>
                          </Link>
                        )}

                        <button type="button" className="dash-signal" onClick={startEdit}>
                          <span className="dash-signal__icon dash-signal__icon--blue" aria-hidden="true">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M13 3 5.5 13.5H11L10 21l8-11.5h-5.5z" />
                            </svg>
                          </span>
                          <span className="dash-signal__body">
                            <span className="dash-signal__k">Profile strength</span>
                            <span className="dash-signal__v">{strength.percent}% complete</span>
                            <span className="dash-signal__m">
                              {pendingSteps.length === 0
                                ? "All steps done"
                                : `${pendingSteps.length} left · ${pendingSteps[0].label}`}
                            </span>
                          </span>
                        </button>

                        <Link href={circleSignal.href} className="dash-signal">
                          <span className={`dash-signal__icon dash-signal__icon--${circleSignal.tone}`} aria-hidden="true">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="9" cy="8.5" r="3.8" />
                              <path d="M2.2 20.6c0-3.6 2.9-6.2 6.8-6.2s6.8 2.6 6.8 6.2z" />
                              <circle cx="17.3" cy="9.5" r="2.8" />
                              <path d="M17.4 14.2c2.7 0 4.6 2 4.6 4.7v1.7h-4.2" />
                            </svg>
                          </span>
                          <span className="dash-signal__body">
                            <span className="dash-signal__k">{circleSignal.k}</span>
                            <span className="dash-signal__v">{circleSignal.v}</span>
                            <span className="dash-signal__m">{circleSignal.m}</span>
                          </span>
                        </Link>
                      </section>

                      <div className="dash-cols">
                        <section className="dash-card" aria-labelledby="dash-entries-title">
                          <div className="dash-card__head">
                            <div>
                              <h2 id="dash-entries-title">Competitions</h2>
                            </div>
                            {myRegistrations.length > 0 && !registrationsError ? (
                              <button type="button" className="dash-link" onClick={() => setActiveTab("entries")}>
                                All {myRegistrations.length} entries
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M5 12h14M13 6l6 6-6 6" />
                                </svg>
                              </button>
                            ) : null}
                          </div>
                          {dataLoading ? (
                            <PreviewSkeletons />
                          ) : registrationsError ? (
                            <DashboardError message={registrationsError} onRetry={loadData} />
                          ) : myRegistrations.length === 0 ? (
                            <EmptyBox
                              icon="trophy"
                              title="No entries yet"
                              copy="Register on FIELD to track it here."
                              ctaHref="/field"
                              ctaLabel="Browse FIELD"
                            />
                          ) : (
                            <>
                              <div className="dash-tiles">
                                {myRegistrations.slice(0, 3).map((reg) => (
                                  <CompetitionPreview
                                    key={reg.registrationId}
                                    registration={reg}
                                    now={now}
                                    teamSize={teamByCompetition[reg.competitionId]?.memberCount}
                                  />
                                ))}
                              </div>
                              {myRegistrations.length > 3 ? (
                                <p className="dash-more">
                                  + {myRegistrations.length - 3} more in Entries
                                </p>
                              ) : null}
                            </>
                          )}
                        </section>

                        <div className="dash-stack">
                          <ProfileStrength steps={steps} onAction={handleStepAction} />

                          <section className="dash-card" aria-labelledby="dash-teams-title">
                            <div className="dash-card__head">
                              <h2 id="dash-teams-title">Teams</h2>
                              {myTeams.length > 0 ? (
                                <Link href="/crew" className="dash-link">Crew</Link>
                              ) : null}
                            </div>
                            {dataLoading ? (
                              <div className="dash-skeleton" aria-busy="true" aria-label="Loading teams">
                                <div className="dash-row">
                                  <div className="dash-skel" style={{ width: 36, height: 36, borderRadius: 8 }} />
                                  <div className="dash-row__main">
                                    <div className="dash-skel" style={{ width: "60%", height: 13 }} />
                                    <div className="dash-skel" style={{ width: "40%", height: 11, marginTop: 6 }} />
                                  </div>
                                </div>
                              </div>
                            ) : myTeams.length === 0 ? (
                              <p className="dash-inline-empty">
                                No teams yet. Find classmates on <Link href="/crew" className="dash-link dash-link--inline">CREW</Link> or start one on a competition page.
                              </p>
                            ) : (
                              <div className="dash-rows">
                                {myTeams.slice(0, 2).map((team) => (
                                  <Link key={team.id} href={`/teams/${team.id}`} className="dash-row dash-row--link">
                                    <span className={`dash-mono dash-mono--${monogramTone(team.name)}`} aria-hidden="true">
                                      {monogramFor(team.name)}
                                    </span>
                                    <span className="dash-row__main">
                                      <b>{team.name}</b>
                                      <span>
                                        {team.competitionTitle || "Competition"} · {team.memberCount} {team.memberCount === 1 ? "member" : "members"}
                                      </span>
                                    </span>
                                    <span className={`dash-pill ${team.status === "active" ? "dash-pill--live" : "dash-pill--neutral"}`}>
                                      {team.status === "active" ? "Active" : team.status === "closed" ? "Closed" : "Disbanded"}
                                    </span>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </section>
                        </div>
                      </div>

                      <div className="dash-cols2">
                        <section className="dash-card" aria-labelledby="dash-apps-title">
                          <div className="dash-card__head">
                            <div>
                              <h2 id="dash-apps-title">Applications</h2>
                            </div>
                            {applications.length > 0 ? (
                              <Link href="/applications" className="dash-link">All {applications.length}</Link>
                            ) : null}
                          </div>
                          {applicationsLoading ? (
                            <div className="dash-skeleton" aria-busy="true" aria-label="Loading applications">
                              {[0, 1].map((n) => (
                                <div key={n} className="dash-row">
                                  <div className="dash-skel" style={{ width: 36, height: 36, borderRadius: 8 }} />
                                  <div className="dash-row__main">
                                    <div className="dash-skel" style={{ width: "64%", height: 13 }} />
                                    <div className="dash-skel" style={{ width: "44%", height: 11, marginTop: 6 }} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : applicationsError ? (
                            <p className="dash-inline-empty">
                              Applications aren't available right now. <button type="button" className="dash-link dash-link--inline" onClick={loadData}>Retry</button>
                            </p>
                          ) : applications.length === 0 ? (
                            <EmptyBox
                              icon="briefcase"
                              title="No applications yet"
                              copy="Apply on Internships to track it here."
                              ctaHref="/opportunities/internships"
                              ctaLabel="Browse internships"
                            />
                          ) : (
                            <div className="dash-rows">
                              {applications.slice(0, 3).map((app) => {
                                const badge = applicationPill(app.status);
                                return (
                                  <Link key={app.id} href="/applications" className="dash-row dash-row--link">
                                    <span className={`dash-mono dash-mono--${monogramTone(app.organization || app.internshipTitle)}`} aria-hidden="true">
                                      {monogramFor(app.organization || app.internshipTitle)}
                                    </span>
                                    <span className="dash-row__main">
                                      <b>{app.internshipTitle}</b>
                                      <span>{app.organization || "Organisation not listed"} · {submittedLabel(app.submittedAt)}</span>
                                    </span>
                                    <span className={`dash-pill dash-pill--${badge.pill}`}>{badge.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </section>

                        <section className="dash-card" aria-labelledby="dash-social-title">
                          <div className="dash-card__head">
                            <div>
                              <h2 id="dash-social-title">Circle &amp; records</h2>
                            </div>
                            <Link href="/circle" className="dash-link">Open Circle</Link>
                          </div>
                          <div className="dash-stat-grid">
                            <div className="dash-stat">
                              <b>{connectionSummary ? connectionSummary.connections : "—"}</b>
                              <span>Connections</span>
                              <em>
                                {connectionSummary
                                  ? connectionSummary.incomingPending > 0
                                    ? `${connectionSummary.incomingPending} request${connectionSummary.incomingPending === 1 ? "" : "s"} waiting`
                                    : "No pending requests"
                                  : "Unavailable right now"}
                              </em>
                            </div>
                            <div className="dash-stat">
                              <b>{recordsCount === null ? "—" : recordsCount}</b>
                              <span>Student records</span>
                              <em>
                                {recordsError ? "Couldn't load records" : recordsCount && recordsCount > 0 ? "Showing on your profile" : "Add your first achievement"}
                              </em>
                            </div>
                          </div>
                          <div className="dash-social-actions">
                            <Link href={user ? `/circle/${user.id}` : "/circle"} className="dash-btn dash-btn--secondary dash-btn--sm">
                              {recordsError ? "Retry on profile" : recordsCount === 0 ? "Add a record" : "Open my profile"}
                            </Link>
                            {connectionSummary && connectionSummary.incomingPending > 0 ? (
                              <Link href="/circle/connections" className="dash-btn dash-btn--orange dash-btn--sm">
                                Review the {connectionSummary.incomingPending === 1 ? "request" : `${connectionSummary.incomingPending} requests`}
                              </Link>
                            ) : null}
                          </div>
                        </section>
                      </div>

                      <ProfileSummary
                        profile={profile}
                        selectedCollege={selectedCollege}
                        email={user.email}
                        saveSuccess={saveSuccess}
                        avatarPreview={avatarPreview}
                        avatarSaving={avatarSaving}
                        avatarError={avatarError}
                        visibilitySaving={visibilitySaving}
                        visibilityError={visibilityError}
                        onAvatarChange={handleAvatarChange}
                        onToggleVisibility={toggleVisibility}
                        onEdit={startEdit}
                      />
                    </div>
                  )}
                </div>
              ) : null}

              {activeTab === "entries" ? (
                <div className="dash-panel" role="tabpanel" id="dash-panel-entries" aria-labelledby="dash-tab-entries" key="entries">
                  <div className="dash-stack">
                    <section className="dash-card" aria-labelledby="dash-all-entries-title">
                      <div className="dash-card__head">
                        <div>
                          <h2 id="dash-all-entries-title">Entries</h2>
                        </div>
                        <Link href="/field" className="dash-link">Browse FIELD</Link>
                      </div>
                      {dataLoading ? (
                        <div className="dash-skeleton" aria-busy="true" aria-label="Loading entries">
                          {[0, 1].map((n) => (
                            <div key={n} className="dash-row">
                              <div className="dash-skel" style={{ width: 36, height: 36, borderRadius: 8 }} />
                              <div className="dash-row__main">
                                <div className="dash-skel" style={{ width: "60%", height: 13 }} />
                                <div className="dash-skel" style={{ width: "40%", height: 11, marginTop: 6 }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : registrationsError ? (
                        <DashboardError message={registrationsError} onRetry={loadData} />
                      ) : myRegistrations.length === 0 ? (
                        <EmptyBox
                          icon="trophy"
                          title="No competition entries yet"
                          copy="Register on FIELD to see it here."
                          ctaHref="/field"
                          ctaLabel="Browse competitions"
                        />
                      ) : (
                        <div className="dash-rows">
                          {myRegistrations.map((reg) => {
                            const instant = deadlineInstant(reg.deadlineAt, reg.deadline);
                            const countdown = formatDeadlineCountdown(instant, now);
                            const status = registrationStatus(countdown.tone);
                            const team = teamByCompetition[reg.competitionId];
                            return (
                              <Link key={reg.registrationId} href={`/opportunities/${reg.competitionId}`} className="dash-row dash-row--link">
                                <span className={`dash-mono dash-mono--${monogramTone(reg.title)}`} aria-hidden="true">
                                  {monogramFor(reg.title)}
                                </span>
                                <span className="dash-row__main">
                                  <b>{reg.title || "Competition"}</b>
                                  <span>
                                    {reg.organization || "Organisation not listed"} · {reg.registrationType === "team"
                                      ? team ? `Team ${team.name}` : "Team entry"
                                      : "Solo entry"} · {countdown.text}
                                  </span>
                                </span>
                                <span className={`dash-pill dash-pill--${status.pill}`}>{status.label}</span>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-ink-500" aria-hidden="true">
                                  <path d="m9 6 6 6-6 6" />
                                </svg>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    <div className="dash-cols2">
                      <section className="dash-card" aria-labelledby="dash-teams-tab-title">
                        <div className="dash-card__head">
                          <div>
                            <h2 id="dash-teams-tab-title">Teams</h2>
                          </div>
                          <Link href="/crew" className="dash-link">CREW</Link>
                        </div>
                        {myTeams.length === 0 ? (
                          <p className="dash-inline-empty">
                            No teams yet. Find classmates on <Link href="/crew" className="dash-link dash-link--inline">CREW</Link>.
                          </p>
                        ) : (
                          <div className="dash-rows">
                            {myTeams.map((team) => (
                              <Link key={team.id} href={`/teams/${team.id}`} className="dash-row dash-row--link">
                                <span className={`dash-mono dash-mono--${monogramTone(team.name)}`} aria-hidden="true">
                                  {monogramFor(team.name)}
                                </span>
                                <span className="dash-row__main">
                                  <b>{team.name}</b>
                                  <span>{team.competitionTitle || "Competition"} · {team.memberCount} {team.memberCount === 1 ? "member" : "members"}</span>
                                </span>
                                <span className={`dash-pill ${team.status === "active" ? "dash-pill--live" : "dash-pill--neutral"}`}>
                                  {team.status === "active" ? "Active" : team.status === "closed" ? "Closed" : "Disbanded"}
                                </span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </section>

                      <section className="dash-card" aria-labelledby="dash-apps-tab-title">
                        <div className="dash-card__head">
                          <div>
                            <h2 id="dash-apps-tab-title">Applications</h2>
                          </div>
                          <Link href="/applications" className="dash-link">Open applications</Link>
                        </div>
                        {applicationsLoading ? (
                          <div className="dash-skeleton" aria-busy="true" aria-label="Loading applications">
                            <div className="dash-row">
                              <div className="dash-skel" style={{ width: 36, height: 36, borderRadius: 8 }} />
                              <div className="dash-row__main">
                                <div className="dash-skel" style={{ width: "60%", height: 13 }} />
                                <div className="dash-skel" style={{ width: "40%", height: 11, marginTop: 6 }} />
                              </div>
                            </div>
                          </div>
                        ) : applicationsError ? (
                          <p className="dash-inline-empty">
                            Applications aren't available right now. <button type="button" className="dash-link dash-link--inline" onClick={loadData}>Retry</button>
                          </p>
                        ) : applications.length === 0 ? (
                          <EmptyBox
                            icon="briefcase"
                            title="No applications yet"
                            copy="Apply to an internship and its status shows up here."
                            ctaHref="/opportunities/internships"
                            ctaLabel="Browse internships"
                          />
                        ) : (
                          <div className="dash-rows">
                            {applications.map((app) => {
                              const badge = applicationPill(app.status);
                              return (
                                <Link key={app.id} href="/applications" className="dash-row dash-row--link">
                                  <span className={`dash-mono dash-mono--${monogramTone(app.organization || app.internshipTitle)}`} aria-hidden="true">
                                    {monogramFor(app.organization || app.internshipTitle)}
                                  </span>
                                  <span className="dash-row__main">
                                    <b>{app.internshipTitle}</b>
                                    <span>{app.organization || "Organisation not listed"} · {submittedLabel(app.submittedAt)}</span>
                                  </span>
                                  <span className={`dash-pill dash-pill--${badge.pill}`}>{badge.label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    </div>
                  </div>
                </div>
              ) : null}

              {activeTab === "saved" ? (
                <div className="dash-panel" role="tabpanel" id="dash-panel-saved" aria-labelledby="dash-tab-saved" key="saved">
                  <SavedListingsPanel
                    items={savedItems}
                    loading={savedLoading}
                    error={savedError}
                    now={now}
                    onRetry={() => setSavedRetry((n) => n + 1)}
                    onRemove={removeSaved}
                  />
                </div>
              ) : null}

              {activeTab === "results" ? (
                <div className="dash-panel" role="tabpanel" id="dash-panel-results" aria-labelledby="dash-tab-results" key="results">
                  <section className="dash-card" aria-labelledby="dash-results-title">
                    <div className="dash-card__head">
                      <div>
                        <h2 id="dash-results-title">Results</h2>
                      </div>
                    </div>
                    {registrationsError ? (
                      <DashboardError message={registrationsError} onRetry={loadData} />
                    ) : resultsWaiting.length === 0 ? (
                      <EmptyBox
                        icon="trophy"
                        title="No results yet"
                        copy="Closed entries with published results show up here."
                        ctaHref="/field"
                        ctaLabel="Browse competitions"
                      />
                    ) : (
                      <div className="dash-rows">
                        {resultsWaiting.map((reg) => (
                          <Link key={reg.registrationId} href={`/opportunities/${reg.competitionId}`} className="dash-row dash-row--link">
                            <span className={`dash-mono dash-mono--${monogramTone(reg.title)}`} aria-hidden="true">
                              {monogramFor(reg.title)}
                            </span>
                            <span className="dash-row__main">
                              <b>{reg.title || "Competition"}</b>
                              <span>
                                {reg.organization || "Organisation not listed"} · closed{" "}
                                {(() => {
                                  const instant = deadlineInstant(reg.deadlineAt, reg.deadline);
                                  return instant ? formatShortDate(instant) : "recently";
                                })()}
                              </span>
                            </span>
                            <span className="dash-pill dash-pill--review">Awaiting result</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              ) : null}

              {activeTab === "badges" ? (
                <div className="dash-panel" role="tabpanel" id="dash-panel-badges" aria-labelledby="dash-tab-badges" key="badges">
                  <BadgesPanel
                    badges={evaluatedBadges}
                    state={badgesState}
                    error={badgesError}
                    onRetry={loadData}
                  />
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </PageShell>
  );
}

