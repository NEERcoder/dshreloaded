import {progressLabel} from "../lib/competitionProgress";
import {lazy as loadAssessment,Suspense as AssessmentBoundary} from "react";
const AssessmentUpdates=loadAssessment(()=>import("../assessments/Links"));
import { getPublishedEvents } from "../lib/eventsAccess";
import { FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import PackIcon, { type IconName } from "../components/ui/Icon";
import { useAuth } from "../context/AuthContext";
import { Link, useLocation } from "../lib/router";
import ProfileEditor from "../components/dashboard/ProfileEditor";
import AvatarCropDialog from "../components/dashboard/AvatarCropDialog";
import BadgesPanel, { BadgePopper, type BadgesPanelState } from "../components/dashboard/BadgesPanel";
import SkillsCard, { type SkillSection } from "../components/dashboard/SkillsCard";
import type { SavedListingView } from "../components/dashboard/SavedListingsPanel";
import { initialsOf } from "../components/circle/StudentCard";
import {
  getColleges,
  getCurrentUserProfile,
  createProfile,
  updateProfile,
  getMyCompetitionTeams,
  getMyCompetitionRegistrations,
  getMyConnections,
  getMyPendingRequests,
  getMySentRequests,
  acceptConnectionRequest,
  rejectConnectionRequest,
  cancelConnectionRequest,
  getOpportunityById,
  getStudentRecords,
  getStudentSkills,
  getStudentExperience,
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
  type ConnectionItem,
  type StudentRecord,
  type StudentSkill,
  type StudentExperience,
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
  buildDashboardSteps,
  monogramFor,
  monogramTone,
} from "../lib/dashboard";
import {
  buildQuests,
  computeWeekStreak,
  levelInfo,
  newlyEarnedBadges,
  parseSeenBadgeIds,
  type Quest,
} from "../lib/dashboardRewards";
import { blankDashboardForm, formFromProfile, yearLabel, type DashboardFormState } from "../lib/dashboardForm";

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function formatShortDate(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  return DATE_FORMAT.format(time);
}

function appliedLabel(iso: string): string {
  const date = formatShortDate(iso);
  return date ? `Applied ${date}` : "Applied";
}

function questIcon(quest: Quest): { icon: IconName; tone: "orange" | "blue" | "green" } {
  if (quest.action.type === "edit-profile") return { icon: "profile", tone: "blue" };
  if (quest.action.type === "accordion") {
    if (quest.action.section === "skills") return { icon: "skills", tone: "blue" };
    if (quest.action.section === "experience") return { icon: "experience", tone: "orange" };
    return { icon: "achievements", tone: "green" };
  }
  if (quest.action.href.includes("competitions")) return { icon: "competitions", tone: "orange" };
  if (quest.action.href.includes("internships")) return { icon: "internships", tone: "green" };
  if (quest.action.href.includes("circle")) return { icon: "circle", tone: "blue" };
  if (quest.action.href.includes("crew")) return { icon: "circle", tone: "blue" };
  if (quest.action.href.includes("field")) return { icon: "resume", tone: "orange" };
  return { icon: "achievements", tone: "green" };
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { navigate } = useLocation();

  const currentYear = new Date().getFullYear();
  const graduationYearOptions = useMemo(
    () => Array.from({ length: 8 }, (_, i) => currentYear + i),
    [currentYear]
  );
  const now = useDeadlineNow();
  const avatarInputId = useId();
  const visibilityId = useId();

  const [dataLoading, setDataLoading] = useState(true);
  const [colleges, setColleges] = useState<CollegeRecord[]>([]);
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [myTeams, setMyTeams] = useState<CompetitionTeamRecord[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<MyCompetitionRegistrationSummary[]>([]);
  const [registrationsError, setRegistrationsError] = useState<string | null>(null);
  const [connectionSummary, setConnectionSummary] = useState<ConnectionSummary | null>(null);
  const [receivedRequests, setReceivedRequests] = useState<ConnectionItem[]>([]);
  const [sentRequests, setSentRequests] = useState<ConnectionItem[]>([]);
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [connectionsError, setConnectionsError] = useState<string | null>(null);
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [connectionBusyId, setConnectionBusyId] = useState<string | null>(null);
  const [connectionTab, setConnectionTab] = useState<"received" | "sent" | "connected">("received");
  const [records, setRecords] = useState<StudentRecord[]>([]);
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [experience, setExperience] = useState<StudentExperience[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<SkillSection | null>(null);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);
  const [applicationsLoading, setApplicationsLoading] = useState(true);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [badgesState, setBadgesState] = useState<BadgesPanelState>("loading");
  const [badgesError, setBadgesError] = useState<string | null>(null);
  const [badgeSeen, setBadgeSeen] = useState<string[] | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [openBadgeId, setOpenBadgeId] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState<DashboardFormState>(blankDashboardForm);
  const [headlineError, setHeadlineError] = useState<string | null>(null);
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [cropSource, setCropSource] = useState<{ file: File; id: number } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const cropIdRef = useRef(0);

  const { ids: savedIds, toggle: toggleSaved } = useSavedListings();
  const [savedItems, setSavedItems] = useState<SavedListingView[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedExpanded, setSavedExpanded] = useState(false);

  const seenKey = user ? `javlin.badges.seen.${user.id}` : "";

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { replace: true });
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!seenKey) return;
    setBadgeSeen(parseSeenBadgeIds(window.localStorage.getItem(seenKey)));
    setBannerDismissed(false);
  }, [seenKey]);

  function applyConnections(result: {
    connections: { data: ConnectionItem[] | null; error: string | null };
    received: { data: ConnectionItem[] | null; error: string | null };
    sent: { data: ConnectionItem[] | null; error: string | null };
    summary: { data: ConnectionSummary | null; error: string | null };
  }) {
    const firstError = result.summary.error || result.connections.error || result.received.error || result.sent.error;
    setConnectionsError(firstError ?? null);
    setConnections(result.connections.data ?? []);
    setReceivedRequests(result.received.data ?? []);
    setSentRequests(result.sent.data ?? []);
    setConnectionSummary(result.summary.error ? null : result.summary.data);
    setConnectionsLoading(false);
  }

  async function loadConnections() {
    const [summary, received, sent, accepted] = await Promise.all([
      getConnectionSummary(),
      getMyPendingRequests(),
      getMySentRequests(),
      getMyConnections(),
    ]);
    applyConnections({ connections: accepted, received, sent, summary });
  }

  async function loadMark(uid: string) {
    setSkillsLoading(true);
    const [skillsResult, experienceResult, recordsResult] = await Promise.all([
      getStudentSkills(uid),
      getStudentExperience(uid),
      getStudentRecords(uid),
    ]);
    setSkills(skillsResult.data ?? []);
    setExperience(experienceResult.data ?? []);
    setRecords(recordsResult.data ?? []);
    const firstError = skillsResult.error || experienceResult.error || recordsResult.error;
    setSkillsError(firstError ?? null);
    setRecordsError(recordsResult.error ?? null);
    setSkillsLoading(false);
  }

  async function loadData() {
    setDataLoading(true);
    setLoadError(null);
    setRecordsError(null);
    setSkillsError(null);
    const uid = user?.id;
    const [
      collegesResult,
      profileResult,
      teamsResult,
      summaryResult,
      receivedResult,
      sentResult,
      connectionsResult,
      recordsResult,
      skillsResult,
      experienceResult,
      registrationsResult,
      applicationsResult,
      badgesResult,
    ] = await Promise.all([
      getColleges(),
      getCurrentUserProfile(),
      getMyCompetitionTeams(),
      getConnectionSummary(),
      getMyPendingRequests(),
      getMySentRequests(),
      getMyConnections(),
      uid ? getStudentRecords(uid) : Promise.resolve({ data: [], error: "No active session.", configured: false }),
      uid ? getStudentSkills(uid) : Promise.resolve({ data: [], error: "No active session.", configured: false }),
      uid ? getStudentExperience(uid) : Promise.resolve({ data: [], error: "No active session.", configured: false }),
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
    setMyTeams((teamsResult.data ?? []).filter(t=>t.status==="active"));

    if (registrationsResult.error) {
      setMyRegistrations([]);
      setRegistrationsError(registrationsResult.error);
    } else {
      setMyRegistrations(registrationsResult.data);
      setRegistrationsError(null);
    }

    if (applicationsResult.error) {
      setApplications([]);
      setApplicationsError(applicationsResult.error);
    } else {
      setApplications(applicationsResult.data);
      setApplicationsError(null);
    }
    setApplicationsLoading(false);

    applyConnections({
      connections: connectionsResult,
      received: receivedResult,
      sent: sentResult,
      summary: summaryResult,
    });

    setRecords(recordsResult.data ?? []);
    setSkills(skillsResult.data ?? []);
    setExperience(experienceResult.data ?? []);
    setRecordsError(recordsResult.error ?? null);
    setSkillsError(skillsResult.error || experienceResult.error || null);
    setSkillsLoading(false);

    if (profileResult.error) {
      setLoadError(profileResult.error);
    } else if (profileResult.data) {
      const p = profileResult.data;
      setProfile(p);
      setForm(formFromProfile(p));
      setEditing(false);
    } else {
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
    const events = savedIds.some(id => id.startsWith("event:")) ? getPublishedEvents() : null;
    Promise.all(savedIds.map(async (id) => {
      if (!id.startsWith("event:")) return getOpportunityById(id);
      const feed = await events;
      const event = feed?.status === "ok" ? feed.events.find(e => e.id === id.slice(6)) : null;
      return { data: event ? { title: event.title, organization: event.organizer,
        deadline: event.registrationDeadline, deadlineAt: event.registrationDeadline ? null : event.endsAt } : null,
        error: feed?.status !== "ok" };
    }))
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
  }, [savedIds]);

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
    if (!normalizeHeadline(form.headline)) {
      const message = "Add a headline for your public profile.";
      setHeadlineError(message);
      return message;
    }
    setHeadlineError(null);

    if (form.instagramHandle.trim() && !normalizeInstagramHandle(form.instagramHandle)) {
      return "Instagram should be just your username, like neer_singh, without @ or a link.";
    }
    if (form.phone.trim() && !normalizePhoneNumber(form.phone)) {
      return "Enter a valid phone number, or leave it blank.";
    }
    return null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaveError(null);

    const validationError = validateForm();
    if (validationError) {
      setSaveError(validationError);
      return;
    }

    setSaving(true);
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
  }

  function startEdit() {
    if (profile) {
      setForm(formFromProfile(profile));
    }
    setSaveError(null);
    setEditing(true);
  }

  function cancelEdit() {
    if (!profile) return;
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
    setProfile({ ...profile, isPublic: next });
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarError("Choose a PNG, JPG or WebP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("Keep your photo under 2 MB.");
      return;
    }

    setAvatarError(null);
    cropIdRef.current += 1;
    setCropSource({ file, id: cropIdRef.current });
  }

  async function handleCropConfirm(cropped: File) {
    const preview = URL.createObjectURL(cropped);
    setAvatarPreview(preview);
    setAvatarError(null);
    setAvatarSaving(true);

    const result = await uploadStudentAvatar(cropped);
    setAvatarSaving(false);
    setAvatarPreview(null);
    URL.revokeObjectURL(preview);

    const url = result.data;
    if (result.error || !url) {
      setAvatarError(result.error ?? "We couldn't upload that photo.");
      return;
    }
    setProfile((current) => (current ? { ...current, avatarUrl: url } : current));
    setCropSource(null);
  }

  function closeCropDialog() {
    if (avatarSaving) return;
    setCropSource(null);
    setAvatarError(null);
  }

  function pickPhoto() {
    setAvatarError(null);
    avatarInputRef.current?.click();
  }

  async function handleConnectionAction(kind: "accept" | "decline" | "cancel", id: string) {
    setConnectionBusyId(id);
    setConnectionsError(null);
    const result =
      kind === "accept"
        ? await acceptConnectionRequest(id)
        : kind === "decline"
          ? await rejectConnectionRequest(id)
          : await cancelConnectionRequest(id);
    setConnectionBusyId(null);
    if (result.error) {
      setConnectionsError(result.error);
      return;
    }
    await loadConnections();
  }

  function removeSaved(id: string) {
    setSavedItems((current) => current.filter((item) => item.id !== id));
    toggleSaved(id);
  }

  const selectedCollege = useMemo(
    () => colleges.find((c) => c.id === (profile?.collegeId || form.collegeId)) || null,
    [colleges, profile?.collegeId, form.collegeId]
  );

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
        entryCount: myRegistrations.filter(r=>r.progress!=='incomplete').length,
        recordsCount: recordsError ? null : records.length,
      }),
    [profile, completion.missing, myRegistrations, records.length, recordsError]
  );

  const level = useMemo(() => levelInfo(steps), [steps]);

  const achievementCount = useMemo(
    () => records.filter((record) => record.category === "achievement" || record.category === "certification").length,
    [records]
  );

  const badgeStats: BadgeStats = useMemo(
    () => ({
      competitions: myRegistrations.length,
      connections: connectionSummary?.connections ?? 0,
      internships_applied: applications.length,
      records: records.length,
      skills: skills.length,
      experience: experience.length,
      achievements: achievementCount,
      teams: myTeams.length,
      saved: savedIds.length,
    }),
    [
      myRegistrations.length,
      connectionSummary,
      applications.length,
      records.length,
      skills.length,
      experience.length,
      achievementCount,
      myTeams.length,
      savedIds.length,
    ]
  );
  const evaluatedBadges = useMemo(() => evaluateBadges(badges, badgeStats), [badges, badgeStats]);
  const earnedBadgeCount = countEarnedBadges(evaluatedBadges);

  const newBadges = useMemo(() => newlyEarnedBadges(evaluatedBadges, badgeSeen), [evaluatedBadges, badgeSeen]);
  const bannerBadge = bannerDismissed ? null : newBadges[0] ?? null;

  useEffect(() => {
    if (!bannerBadge) return;
    try {
      navigator.vibrate?.([16, 36, 24]);
    } catch {
      /* vibration is optional */
    }
  }, [bannerBadge]);

  const handleBadgeOpenChange = useCallback((id: string | null) => setOpenBadgeId(id), []);

  useEffect(() => {
    if (badgesState !== "ready" || !seenKey || dataLoading) return;
    const earnedIds = evaluatedBadges.filter((item) => item.earned).map((item) => item.id);
    if (badgeSeen === null) {
      window.localStorage.setItem(seenKey, JSON.stringify(earnedIds));
      setBadgeSeen(earnedIds);
      return;
    }
    if (newBadges.length === 0) {
      const merged = Array.from(new Set([...badgeSeen, ...earnedIds]));
      if (merged.length !== badgeSeen.length) {
        window.localStorage.setItem(seenKey, JSON.stringify(merged));
        setBadgeSeen(merged);
      }
    }
  }, [badgesState, seenKey, dataLoading, badgeSeen, evaluatedBadges, newBadges.length]);

  function dismissBanner() {
    const earnedIds = evaluatedBadges.filter((item) => item.earned).map((item) => item.id);
    if (seenKey) window.localStorage.setItem(seenKey, JSON.stringify(earnedIds));
    setBadgeSeen(earnedIds);
    setBannerDismissed(true);
  }

  const quests = useMemo(() => buildQuests({ badges: evaluatedBadges, steps }), [evaluatedBadges, steps]);

  const activityTimestamps = useMemo(
    () => [
      ...applications.map((item) => item.submittedAt),
      ...myRegistrations.map((item) => item.registeredAt),
      ...skills.map((item) => item.createdAt),
      ...experience.map((item) => item.createdAt),
      ...records.map((item) => item.createdAt),
      ...connections.map((item) => item.createdAt),
      ...sentRequests.map((item) => item.createdAt),
      ...receivedRequests.map((item) => item.createdAt),
      ...myTeams.map((item) => item.createdAt),
    ],
    [applications, myRegistrations, skills, experience, records, connections, sentRequests, receivedRequests, myTeams]
  );
  const week = useMemo(() => computeWeekStreak(activityTimestamps, new Date(now)), [activityTimestamps, now]);

  function handleQuestAction(quest: Quest) {
    if (quest.action.type === "edit-profile") {
      startEdit();
      return;
    }
    if (quest.action.type === "accordion") {
      setOpenSection(quest.action.section);
      return;
    }
    navigate(quest.action.href);
  }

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

  const displayName = profile?.fullName?.trim() || "Student";
  const metaLine = profile
    ? [profile.headline, selectedCollege?.name, profile.course, yearLabel(profile.yearOfStudy), profile.graduationYear ? `Graduates ${profile.graduationYear}` : ""]
        .filter(Boolean)
        .join(" · ")
    : "";
  const avatarSrc = avatarPreview || profile?.avatarUrl || null;

  const selectedConnectionList =
    connectionTab === "received" ? receivedRequests : connectionTab === "sent" ? sentRequests : connections;
  const selectedConnectionEmpty =
    connectionTab === "received"
      ? "No requests waiting."
      : connectionTab === "sent"
        ? "No sent requests."
        : "No connections yet.";

  const visibleSaved = savedExpanded ? savedItems : savedItems.slice(0, 3);

  return (
    <PageShell title="Dashboard | JAVLIN" backgroundPreset="explore">
      <div className="dash dash-v2">
        <div className="dash__inner">
          {dataLoading && !profile && !loadError ? (
            <div className="dash-boot" role="status" aria-live="polite">
              <span className="dash-boot__spinner" aria-hidden="true" />
              Loading your dashboard…
            </div>
          ) : loadError ? (
            <div className="dash-card">
              <div className="dash-empty dash-empty--error" role="alert">
                <b>We couldn't load this section</b>
                <p>{loadError}</p>
                <button type="button" className="dash-btn dash-btn--secondary dash-btn--sm" onClick={loadData}>
                  Retry
                </button>
              </div>
            </div>
          ) : !profile ? (
            <div className="dash-v2__single">
              <ProfileEditor
                profile={null}
                form={form}
                setForm={setForm}
                setHeadlineError={setHeadlineError}
                colleges={colleges}
                graduationYearOptions={graduationYearOptions}
                hasPhoto={false}
                saving={saving}
                saveError={saveError}
                headlineError={headlineError}
                onSubmit={save}
                onCancel={cancelEdit}
              />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="dash-v2__title">Dashboard</h1><Link href="/assessments" className="btn-primary text-xs">My assessments →</Link></div>

              {user && <AssessmentBoundary fallback={null}><AssessmentUpdates/></AssessmentBoundary>}
              {bannerBadge ? (
                <section className="dash-unlock is-pop" aria-live="polite" aria-label="New badge unlocked">
                  <span className="dash-unlock__icon-wrap" aria-hidden="true">
                    <BadgePopper pieces={14} />
                    <span className="dash-unlock__icon">
                      {bannerBadge.imageUrl ? (
                        <img src={bannerBadge.imageUrl} alt="" width={38} height={38} />
                      ) : (
                        <PackIcon name="achievements" size={20} filled />
                      )}
                    </span>
                  </span>
                  <div className="dash-unlock__copy">
                    <span className="dash-unlock__eyebrow">New badge unlocked</span>
                    <b>{bannerBadge.name}</b>
                    <span>
                      {bannerBadge.description ? `${bannerBadge.description}. ` : ""}
                      {earnedBadgeCount} of {evaluatedBadges.length} badges earned.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="dash-unlock__view"
                    onClick={() => {
                      setOpenBadgeId(bannerBadge.id);
                      dismissBanner();
                    }}
                  >
                    View
                  </button>
                </section>
              ) : null}

              <section className="dash-card dash-profile" aria-labelledby="dash-profile-name">
                <div className="dash-profile__grid">
                  <div className="dash-profile__main">
                    <div className="dash-profile__id">
                      <div className="dash-story-wrap">
                        <span className="dash-story" aria-hidden="true">
                          <span className="dash-story__inner">
                            {avatarSrc ? (
                              <img src={avatarSrc} alt="" width={108} height={108} />
                            ) : (
                              <span className="dash-story__initials">{initialsOf(displayName)}</span>
                            )}
                          </span>
                        </span>
                        <button
                          type="button"
                          className="dash-story__edit"
                          aria-label={avatarSaving ? "Uploading profile photo" : "Change profile photo"}
                          title="Change photo"
                          onClick={pickPhoto}
                          disabled={avatarSaving}
                        >
                          <Icon name="image" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="dash-profile__copy">
                        <div className="dash-profile__name-row">
                          <h2 id="dash-profile-name">{displayName}</h2>
                          <span className={`dash-pill ${profile.isPublic ? "dash-pill--won" : "dash-pill--neutral"}`}>
                            {profile.isPublic ? "Public profile" : "Private profile"}
                          </span>
                        </div>
                        <p className="dash-profile__meta">{metaLine}</p>
                        <dl className="dash-profile__stats">
                          <div>
                            <dt>Applied</dt>
                            <dd>{applicationsLoading ? "N/A" : applications.length}</dd>
                          </div>
                          <div>
                            <dt>Entries</dt>
                            <dd>{registrationsError ? "N/A" : myRegistrations.length}</dd>
                          </div>
                          <div>
                            <dt>Connections</dt>
                            <dd>{connectionSummary ? connectionSummary.connections : "N/A"}</dd>
                          </div>
                        </dl>
                      </div>
                    </div>
                  </div>

                  <div className="dash-level" aria-label="Profile level">
                    <span className="dash-level__tag">
                      LEVEL {level.level} · {level.title.toUpperCase()}
                    </span>
                    <b className="dash-level__line">
                      {level.nextTitle ? `${level.percent}% of the way to ${level.nextTitle}` : "Top level reached"}
                    </b>
                    <div
                      className="dash-level__bar"
                      role="progressbar"
                      aria-label="Profile strength"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={level.percent}
                    >
                      <span style={{ width: `${level.percent}%` }} />
                    </div>
                    <span className="dash-level__next">
                      {level.stepsLeft > 0 && level.nextStepLabel
                        ? `${level.stepsLeft} step${level.stepsLeft === 1 ? "" : "s"} left: ${level.nextStepLabel}`
                        : "Every profile step is done."}
                    </span>
                  </div>

                  <div className="dash-profile__actions">
                    <button
                      type="button"
                      className="dash-btn dash-btn--primary"
                      aria-expanded={editing}
                      onClick={() => (editing ? cancelEdit() : startEdit())}
                    >
                      {editing ? "Close editor" : "Edit profile"} <Icon name="chevron-down" className={`h-4 w-4 ${editing ? "rotate-180" : ""}`} />
                    </button>
                    <button
                      type="button"
                      className="dash-btn dash-btn--ghost"
                      aria-label={avatarSaving ? "Uploading photo" : "Change photo"}
                      onClick={pickPhoto}
                      disabled={avatarSaving}
                    >
                      <Icon name="image" className="h-4 w-4" /> {avatarSaving ? "Uploading…" : <span><span className="hidden sm:inline">Change </span>Photo</span>}
                    </button>
                    <Link href={`/circle/${profile.userId}`} className="dash-btn dash-btn--secondary">
                      Public profile <Icon name="arrow-up-right" className="inline-block h-3.5 w-3.5" />
                    </Link>
                  </div>
                  {avatarError && !cropSource ? (
                    <p className="dash-acc__error dash-profile__avatar-error" role="alert">
                      {avatarError}
                    </p>
                  ) : null}
                  <input
                    ref={avatarInputRef}
                    id={avatarInputId}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    tabIndex={-1}
                    onChange={handleAvatarChange}
                  />
                </div>

                {editing ? (
                  <div className="dash-profile__editor">
                    <ProfileEditor
                      profile={profile}
                      form={form}
                      setForm={setForm}
                      setHeadlineError={setHeadlineError}
                      colleges={colleges}
                      graduationYearOptions={graduationYearOptions}
                      hasPhoto={Boolean(avatarSrc)}
                      saving={saving}
                      saveError={saveError}
                      headlineError={headlineError}
                      onSubmit={save}
                      onCancel={cancelEdit}
                    />
                    <div className="dash-profile__extras">
                      <div className="dash-profile__extra dash-profile__extra--photo">
                        <span className="dash-profile__extra-thumb" aria-hidden="true">
                          {avatarSrc ? (
                            <img src={avatarSrc} alt="" width={44} height={44} />
                          ) : (
                            <Icon name="image" className="h-4 w-4" />
                          )}
                        </span>
                        <div className="dash-profile__extra-copy">
                          <span className="dash-profile__extra-label">Profile photo</span>
                          <span className="dash-profile__extra-hint">
                            {avatarSaving ? "Uploading…" : "PNG, JPG or WebP, up to 2 MB. Crop and zoom before saving."}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="dash-btn dash-btn--ghost dash-btn--sm"
                          onClick={pickPhoto}
                          disabled={avatarSaving}
                        >
                          Change
                        </button>
                        {avatarError ? <p className="dash-acc__error" role="alert">{avatarError}</p> : null}
                      </div>
                      <div className="dash-profile__extra">
                        <input
                          id={visibilityId}
                          type="checkbox"
                          checked={profile.isPublic}
                          disabled={visibilitySaving}
                          onChange={() => void toggleVisibility()}
                        />
                        <label htmlFor={visibilityId} className="dash-profile__extra-label">
                          Show my profile on CIRCLE
                        </label>
                        <span className="dash-profile__extra-hint">
                          {profile.isPublic ? "Other students can find you." : "Only you can see your profile."}
                        </span>
                        {visibilityError ? <p className="dash-acc__error" role="alert">{visibilityError}</p> : null}
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>

              <BadgesPanel
                badges={evaluatedBadges}
                state={badgesState}
                error={badgesError}
                onRetry={loadData}
                newBadgeIds={newBadges.map((badge) => badge.id)}
                openBadgeId={openBadgeId}
                onOpenBadgeChange={handleBadgeOpenChange}
              />

              <div className="dashboard-panels">
                  <div className="dv-card--skills">
                    <SkillsCard
                      skills={skills}
                      experience={experience}
                      records={records}
                      loading={skillsLoading}
                      error={skillsError}
                      openSection={openSection}
                      onOpenSection={setOpenSection}
                      onChanged={() => {
                        void loadMark(user.id);
                        void loadData();
                      }}
                    />
                  </div>

                <div className="dashboard-summary">
                  <section className="dash-card dv-card dv-card--quests" aria-labelledby="dv-quests-title">
                    <div className="dash-card__head">
                      <h2 id="dv-quests-title"><Icon name="target" aria-hidden="true" />Your quests</h2>
                      <span className="dv-card__count">{quests.active.length + quests.moreCount}</span>
                    </div>
                    {quests.active.length === 0 ? (
                      <p className="dash-acc__empty">Every quest is done. Nice work.</p>
                    ) : (
                      <ul className="dv-quests">
                        {quests.active.map((quest) => {
                          const art = questIcon(quest);
                          return (
                            <li key={quest.id} className="dv-quest">
                              <span className={`dv-quest__tile is-${art.tone}`} aria-hidden="true">
                                <PackIcon name={art.icon} size={18} filled />
                              </span>
                              <div className="dv-quest__body">
                                <b>{quest.title}</b>
                                <em>{quest.reward}</em>
                                <div
                                  className="dash-meter"
                                  role="progressbar"
                                  aria-label={`${quest.title} progress`}
                                  aria-valuemin={0}
                                  aria-valuemax={quest.target}
                                  aria-valuenow={quest.current}
                                >
                                  <span className="dash-meter__fill" style={{ width: `${quest.percent}%` }} />
                                </div>
                                <span className="dv-quest__ratio">
                                  {quest.current} / {quest.target}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="dash-btn dash-btn--primary dash-btn--sm dv-quest__cta"
                                onClick={() => handleQuestAction(quest)}
                              >
                                {quest.cta}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {quests.moreCount > 0 ? (
                      <p className="dv-more">+{quests.moreCount} more quest{quests.moreCount === 1 ? "" : "s"}</p>
                    ) : null}
                    {quests.completedCount > 0 ? (
                      <p className="dv-done-count">
                        <span aria-hidden="true">✓</span> {quests.completedCount} quest
                        {quests.completedCount === 1 ? "" : "s"} completed
                      </p>
                    ) : null}
                  </section>
                  <div className="dashboard-social">
                  <section className="dash-card dv-card dv-card--requests" aria-labelledby="dv-requests-title">
                    <div className="dash-card__head">
                      <h2 id="dv-requests-title"><Icon name="users" aria-hidden="true" />Requests &amp; connections</h2>
                      <Link href="/circle/connections" className="dv-card__link">
                        Circle <Icon name="arrow-up-right" className="inline-block h-3.5 w-3.5" />
                      </Link>
                    </div>
                    <div className="dv-seg" role="tablist" aria-label="Connections">
                      {(
                        [
                          ["received", "Received", connectionSummary?.incomingPending ?? 0],
                          ["sent", "Sent", connectionSummary?.outgoingPending ?? 0],
                          ["connected", "Connected", connectionSummary?.connections ?? 0],
                        ] as const
                      ).map(([id, label, count]) => (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={connectionTab === id}
                          className={`dv-seg__btn${connectionTab === id ? " is-active" : ""}`}
                          onClick={() => setConnectionTab(id)}
                        >
                          {label} <span>{count}</span>
                        </button>
                      ))}
                    </div>
                    {connectionsError ? (
                      <div className="dash-empty dash-empty--error" role="alert">
                        <b>We couldn't load connections</b>
                        <p>{connectionsError}</p>
                        <button type="button" className="dash-btn dash-btn--ghost dash-btn--sm" onClick={() => void loadConnections()}>
                          Retry
                        </button>
                      </div>
                    ) : connectionsLoading ? (
                      <div className="dash-skeleton" role="status"><span className="sr-only">Loading connections…</span>
                        <div className="dash-skel" style={{ height: 44, borderRadius: 12 }} />
                      </div>
                    ) : selectedConnectionList.length === 0 ? (
                      <div className="dv-empty-row">
                        <span>{selectedConnectionEmpty}</span>
                        {connectionTab !== "connected" ? (
                          <Link href="/circle" className="dash-btn dash-btn--primary dash-btn--sm">
                            Find people
                          </Link>
                        ) : null}
                      </div>
                    ) : (
                      <ul className="dv-list">
                        {selectedConnectionList.slice(0, 4).map((item) => {
                          const name = item.peer?.fullName || item.peerName || "Student";
                          const sub = item.peer
                            ? [item.peer.collegeName, item.peer.course].filter(Boolean).join(" · ")
                            : "";
                          return (
                            <li key={item.connectionId} className="dv-item dv-item--connect">
                              <span className={`dash-mono dash-mono--${monogramTone(item.peerUserId)}`} aria-hidden="true">
                                {initialsOf(name)}
                              </span>
                              <div className="dv-item__main">
                                <b><Link href={`/circle/${item.peerUserId}`}>{name}</Link></b>
                                {sub ? <span>{sub}</span> : null}
                                {connectionTab === "received" ? (
                                  <span className="dv-item__actions">
                                    <button
                                      type="button"
                                      className="dash-btn dash-btn--primary dash-btn--sm"
                                      disabled={connectionBusyId === item.connectionId}
                                      onClick={() => void handleConnectionAction("accept", item.connectionId)}
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      className="dash-btn dash-btn--secondary dash-btn--sm"
                                      disabled={connectionBusyId === item.connectionId}
                                      onClick={() => void handleConnectionAction("decline", item.connectionId)}
                                    >
                                      Decline
                                    </button>
                                  </span>
                                ) : connectionTab === "sent" ? (
                                  <span className="dv-item__actions">
                                    <button
                                      type="button"
                                      className="dash-btn dash-btn--secondary dash-btn--sm"
                                      disabled={connectionBusyId === item.connectionId}
                                      onClick={() => void handleConnectionAction("cancel", item.connectionId)}
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : null}
                              </div>
                              {connectionTab === "connected" ? (
                                <Link href={`/circle/${item.peerUserId}`} className="dv-card__link">
                                  View
                                </Link>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                  <section className="dash-card dv-card dv-card--week" aria-labelledby="dv-week-title">
                    <div className="dash-card__head">
                      <h2 id="dv-week-title"><Icon name="calendar" aria-hidden="true" />This week</h2>
                      <span className={`dash-pill ${week.streak > 0 ? "dash-pill--soon" : "dash-pill--neutral"}`}>
                        {week.streak} day{week.streak === 1 ? "" : "s"} streak
                      </span>
                    </div>
                    <ol className="dv-week" aria-label="Days this week">
                      {week.days.map((day) => (
                        <li
                          key={day.key}
                          className={`dv-week__day is-${day.state}${day.active ? " is-active" : ""}`}
                          aria-label={`${day.name}: ${day.active ? "active" : day.state}`}
                        >
                          <span className="dv-week__dot" aria-hidden="true">
                            {day.active ? "✓" : ""}
                          </span>
                          <span className="dv-week__label" aria-hidden="true">
                            {day.label}
                          </span>
                        </li>
                      ))}
                    </ol>
                    <p className="dv-week__hint">
                      {week.hasActivity
                        ? "Apply, enter, connect or update your profile to keep the streak going."
                        : "Apply, enter, connect or update your profile to start a streak."}
                    </p>
                  </section>
                  </div>
                </div>
                <div className="dashboard-activity">
                  <section className="dash-card dv-card dv-card--comps" aria-labelledby="dv-comps-title">
                    <div className="dash-card__head">
                      <div className="dash-ring__heading">
                        <h2 id="dv-comps-title"><Icon name="trophy" aria-hidden="true" />Competitions &amp; rounds</h2>
                        <span className="dv-card__count">{myRegistrations.length}</span>
                      </div>
                      <Link href="/opportunities/competitions" className="dv-card__link">
                        All <Icon name="arrow-up-right" className="inline-block h-3.5 w-3.5" />
                      </Link>
                    </div>
                    {registrationsError ? (
                      <div className="dash-empty dash-empty--error" role="alert">
                        <b>We couldn't load your entries</b>
                        <p>{registrationsError}</p>
                        <button type="button" className="dash-btn dash-btn--ghost dash-btn--sm" onClick={loadData}>
                          Retry
                        </button>
                      </div>
                    ) : myRegistrations.length === 0 ? (
                      <div className="dv-empty-row">
                        <span>No competitions entered yet.</span>
                        <Link href="/opportunities/competitions" className="dash-btn dash-btn--primary dash-btn--sm">
                          Browse
                        </Link>
                      </div>
                    ) : (
                      <ul className="dv-list">
                        {myRegistrations.slice(0, 3).map((reg) => {
                          const instant = deadlineInstant(reg.deadlineAt, reg.deadline);
                          const countdown = formatDeadlineCountdown(instant, now);
                          const daysLeft = instant !== null && instant > now && countdown.tone !== "closed" ? countdown.text : null;
                          return (
                            <li key={reg.registrationId} className="dv-item">
                              <span className={`dash-mono dash-mono--${monogramTone(reg.title || reg.competitionId)}`} aria-hidden="true">
                                {monogramFor(reg.title || "Competition")}
                              </span>
                              <div className="dv-item__main">
                                <b><Link href={`/opportunities/${reg.competitionId}`}>{reg.title || "Competition"}</Link></b>
                                <span>
                                  {[reg.organization, reg.registrationType === "team" ? "Team" : "Solo", reg.liveRound ? "Live · "+reg.liveRound : daysLeft]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </div>
                              <Link className="jv-status" data-progress={reg.progress}
                                href={reg.progress==="incomplete" && reg.teamId ? "/teams/"+reg.teamId : `/opportunities/${reg.competitionId}${reg.roundCount ? "#rounds" : "#registration"}`}>
                                {progressLabel[reg.progress]}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                  <section className="dash-card dv-card dv-card--internships" aria-labelledby="dv-internships-title">
                    <div className="dash-card__head">
                      <div className="dash-ring__heading">
                        <h2 id="dv-internships-title"><Icon name="briefcase" aria-hidden="true" />Internships applied</h2>
                        <span className="dv-card__count">{applications.length}</span>
                      </div>
                      <Link href="/applications" className="dv-card__link">
                        All <Icon name="arrow-up-right" className="inline-block h-3.5 w-3.5" />
                      </Link>
                    </div>
                    {applicationsError ? (
                      <div className="dash-empty dash-empty--error" role="alert">
                        <b>We couldn't load applications</b>
                        <p>{applicationsError}</p>
                      </div>
                    ) : applicationsLoading ? (
                      <div className="dash-skeleton" role="status"><span className="sr-only">Loading applications…</span>
                        <div className="dash-skel" style={{ height: 44, borderRadius: 12 }} />
                      </div>
                    ) : applications.length === 0 ? (
                      <div className="dv-empty-row">
                        <span>No applications yet.</span>
                        <Link href="/opportunities/internships" className="dash-btn dash-btn--primary dash-btn--sm">
                          Browse
                        </Link>
                      </div>
                    ) : (
                      <ul className="dv-list">
                        {applications.slice(0, 3).map((app) => {
                          const pill = applicationPill(app.status);
                          return (
                            <li key={app.id} className="dv-item">
                              <span className={`dash-mono dash-mono--${monogramTone(app.organization || app.internshipId)}`} aria-hidden="true">
                                {monogramFor(app.organization || app.internshipTitle || "Internship")}
                              </span>
                              <div className="dv-item__main">
                                <b><Link href="/applications">{app.internshipTitle || "Internship"}</Link></b>
                                <span>
                                  {[app.organization, appliedLabel(app.submittedAt)].filter(Boolean).join(" · ")}
                                </span>
                              </div>
                              <span className={`dash-pill dash-pill--${pill.pill}`}>{pill.label}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                  <section className="dash-card dv-card dv-card--saved" aria-labelledby="dv-saved-title">
                    <div className="dash-card__head">
                      <div className="dash-ring__heading">
                        <h2 id="dv-saved-title"><Icon name="bookmark" aria-hidden="true" />Saved</h2>
                        <span className="dv-card__count">{savedItems.length}</span>
                      </div>
                      {savedItems.length > 3 ? (
                        <button
                          type="button"
                          className="dv-card__link"
                          aria-expanded={savedExpanded}
                          onClick={() => setSavedExpanded((value) => !value)}
                        >
                          {savedExpanded ? "Less" : "All"} <Icon name="arrow-up-right" className="inline-block h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    {savedError ? (
                      <div className="dash-empty dash-empty--error" role="alert">
                        <b>We couldn't load saved items</b>
                        <p>{savedError}</p>
                      </div>
                    ) : savedLoading ? (
                      <div className="dash-skeleton" role="status"><span className="sr-only">Loading saved opportunities…</span>
                        <div className="dash-skel" style={{ height: 44, borderRadius: 12 }} />
                      </div>
                    ) : savedItems.length === 0 ? (
                      <div className="dv-empty-row">
                        <span>Nothing saved yet.</span>
                        <Link href="/field" className="dash-btn dash-btn--primary dash-btn--sm">
                          Browse
                        </Link>
                      </div>
                    ) : (
                      <ul className="dv-list">
                        {visibleSaved.map((item) => {
                          const instant = deadlineInstant(item.deadlineAt, item.deadline);
                          const countdown = instant !== null && instant > now ? formatDeadlineCountdown(instant, now) : null;
                          return (
                            <li key={item.id} className="dv-item">
                              <span className={`dash-mono dash-mono--${monogramTone(item.title || item.id)}`} aria-hidden="true">
                                {monogramFor(item.title || "Saved")}
                              </span>
                              <div className="dv-item__main">
                                <b>{item.missing ? "No longer available" : (
                                  <Link href={item.id.startsWith("event:") ? "/events?event=" + encodeURIComponent(item.id.slice(6)) : "/opportunities/" + item.id}>
                                    {item.title || "Saved opportunity"}
                                  </Link>
                                )}</b>
                                {item.organization ? <span>{item.organization}</span> : null}
                              </div>
                              {countdown ? (
                                <span className="dash-pill dash-pill--live">{countdown.text}</span>
                              ) : null}
                              <button
                                type="button"
                                className="dv-remove"
                                aria-label={`Remove ${item.title || "saved opportunity"}`}
                                onClick={() => removeSaved(item.id)}
                              >
                                ×
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                  <section className="dash-card dv-card dv-card--teams" aria-labelledby="dv-teams-title">
                    <div className="dash-card__head">
                      <div className="dash-ring__heading">
                        <h2 id="dv-teams-title"><Icon name="users" aria-hidden="true" />Teams</h2>
                        <span className="dv-card__count">{myTeams.length}</span>
                      </div>
                      <Link href="/crew" className="dv-card__link">
                        Crew <Icon name="arrow-up-right" className="inline-block h-3.5 w-3.5" />
                      </Link>
                    </div>
                    {myTeams.length === 0 ? (
                      <div className="dv-empty-row">
                        <span>No teams yet.</span>
                        <Link href="/crew" className="dash-btn dash-btn--primary dash-btn--sm">
                          Find a team
                        </Link>
                      </div>
                    ) : (
                      <ul className="dv-list">
                        {myTeams.slice(0, 3).map((team) => (
                          <li key={team.id} className="dv-item">
                            <span className={`dash-mono dash-mono--${monogramTone(team.id)}`} aria-hidden="true">
                              {monogramFor(team.name || "Team")}
                            </span>
                            <div className="dv-item__main">
                              <b><Link href={`/teams/${team.id}`}>{team.name || "Team"}</Link></b>
                              <span>
                                {[team.competitionTitle, `${team.memberCount} member${team.memberCount === 1 ? "" : "s"}`]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </div>
                            <span className={`dash-pill ${team.captainUserId === user.id ? "dash-pill--soon" : "dash-pill--neutral"}`}>
                              {team.captainUserId === user.id ? "Captain" : "Member"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {cropSource ? (
        <AvatarCropDialog
          key={cropSource.id}
          file={cropSource.file}
          saving={avatarSaving}
          error={avatarError}
          onCancel={closeCropDialog}
          onPickAnother={pickPhoto}
          onConfirm={(cropped) => void handleCropConfirm(cropped)}
        />
      ) : null}
    </PageShell>
  );
}
