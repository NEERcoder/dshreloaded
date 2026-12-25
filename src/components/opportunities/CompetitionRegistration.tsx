import { progressLabel, progressOf, rosterHint, type Progress } from "../../lib/competitionProgress";
import { cue } from "../../lib/feedback";
import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import RoundTracker from "./RoundTracker";
import { Link, useLocation } from "../../lib/router";
import { useAuth } from "../../context/AuthContext";
import {
  competitionRegistrationOptions,
  createCompetitionTeam,
  getCompetitionRegisteredTeamCount,
  getDiscoverableCompetitionTeams,
  getMyCompetitionRegistration,
  isListingOpen,
  joinCompetitionTeamByCode,
  registerForCompetitionSolo,
  requestToJoinCompetitionTeam,
  submitCompetitionTeamRegistration,
  withdrawCompetitionRegistration,
  type DiscoverableCompetitionTeam,
  type MyCompetitionRegistration,
  type OpportunityRecord,
} from "../../lib/dataAccess";
import { deadlineInstant, formatDeadlineCountdown } from "../../lib/deadline";
import { useDeadlineNow } from "../../hooks/useDeadlineNow";

type Props = { opportunity: OpportunityRecord; roundJump: number; onRegistered: (value: Progress | null) => void };

type Mode = "menu" | "solo" | "create" | "join";

/**
 * The Register Now block on a competition page.
 *
 * Which paths are offered comes from `competitionRegistrationOptions()`, the
 * same rule the database applies, so a competition that needs four people never
 * shows a solo button. Nothing here is a security control: every action below
 * is an RPC that re-checks authentication, the deadline, capacity and existing
 * membership server-side, and an error from that check is what the user sees.
 */
export default function CompetitionRegistration({ opportunity, roundJump, onRegistered }: Props) {
  const { user, loading: authLoading } = useAuth();
  const { navigate } = useLocation();

  const [registration, setRegistration] = useState<MyCompetitionRegistration | null>(null);
  const [registrationError, setRegistrationError] = useState(false);
  const [registrationLoaded, setRegistrationLoaded] = useState(false);
  const revision = useRef(0);
  const [mode, setMode] = useState<Mode>("menu");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [code, setCode] = useState("");
  const [discoverable, setDiscoverable] = useState<DiscoverableCompetitionTeam[]>([]);
  const [requestedTeamIds, setRequestedTeamIds] = useState<string[]>([]);
  const [registeredTeams, setRegisteredTeams] = useState<number | null>(null);

  const instant = deadlineInstant(opportunity.deadlineAt, opportunity.deadline);
  const now = useDeadlineNow(instant);
  const open = isListingOpen(opportunity, now);
  const countdown = formatDeadlineCountdown(instant, now);
  const options = competitionRegistrationOptions(opportunity);

  const isCompetition = opportunity.category === "competition";

  async function refreshRegistration() {
    const version = ++revision.current;
    const [result,count] = await Promise.all([
      user ? getMyCompetitionRegistration(opportunity.id) : Promise.resolve({data:null,error:null}),
      getCompetitionRegisteredTeamCount(opportunity.id)
    ]);
    if (version !== revision.current) return;
    setRegistrationError(Boolean(result.error));
    if (!result.error) setRegistration(result.data);
    setRegisteredTeams(count.error ? null : count.data);
    setRegistrationLoaded(true);
  }
  useEffect(() => {
    const refresh = () => { if (!document.hidden) void refreshRegistration(); };
    refresh();
    const timer = user ? window.setInterval(refresh, 20000) : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      revision.current++;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user?.id, opportunity.id]);

  useEffect(() => {
    if (mode !== "join") return;
    let cancelled = false;
    getDiscoverableCompetitionTeams(opportunity.id).then((result) => {
      // `recruiting` is false once the deadline passes, the team is full or it
      // has withdrawn.
      if (!cancelled) setDiscoverable((result.data ?? []).filter((team) => team.recruiting));
    });
    return () => {
      cancelled = true;
    };
  }, [mode, opportunity.id]);

  const entered = registration?.status === "registered";
  const progress = registration ? progressOf(registration) : null;
  useEffect(() => { onRegistered(progress); }, [progress, onRegistered]);
  const minSize = opportunity.minTeamSize ?? 1;
  const maxSize = opportunity.maxTeamSize;
  const rosterSize = registration?.memberCount ?? 0;
  const enough = rosterSize >= minSize && (!maxSize || rosterSize <= maxSize);

  function goToSignIn() {
    navigate(`/login?next=${encodeURIComponent(`/opportunities/${opportunity.id}`)}`);
  }

  async function run(action: () => Promise<{ error: string | null; data: unknown }>, success: string) {
    setBusy(true);
    setNotice(null);
    const result = await action();
    if (result.error) {
      setBusy(false);
      setNotice(result.error);
      return false;
    }
    await refreshRegistration();
    setBusy(false);
    cue(success.includes("withdrawn") ? "undo" : "complete");
    setNotice(success==="Team created." || success==="Registration withdrawn." ? success : null);
    return true;
  }

  if (!isCompetition || !options.solo && !options.createTeam && !options.joinTeam) {
    // A listing without team formation is an application elsewhere, not an
    // entry here. The external link below the fold is the action.
    return null;
  }

  return (
    <>
    <section id="registration" className="entry-form" aria-label="Registration">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">Registration</p>
          <h2 className="mt-1.5 text-lg font-extrabold text-ink-900">
            {registration ? registration.teamName || "Individual entry" : open ? "Choose how to enter" : "Registration closed"}
          </h2>
        </div>
        <p className="text-sm font-bold text-ink-500">
          {!options.createTeam || registeredTeams === null
            ? ""
            : registeredTeams > 0
            ? `${registeredTeams} team${registeredTeams === 1 ? "" : "s"} registered`
            : "Be the first team in"}
        </p>
      </div>

      {authLoading ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-ink-500">
          <Icon name="loader" className="h-4 w-4 animate-spin" /> Checking your registration…
        </p>
      ) : !user ? (
        <button
          type="button"
          onClick={goToSignIn}
          className="btn-primary mt-4 min-h-[52px] w-full justify-center text-base"
        >
          {open ? "Sign in to register" : "Sign in to check your entry"} <Icon name="arrow" className="h-4 w-4" />
        </button>
      ) : !registrationLoaded ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-ink-500">
          <Icon name="loader" className="h-4 w-4 animate-spin" /> Loading your status…
        </p>
      ) : registrationError ? (
        <button className="opp-out" type="button" onClick={() => void refreshRegistration()}>Couldn’t check your entry. Try again</button>
      ) : registration && progress ? (
        <div className="entry-summary">
          <div className="entry-meta">
            <strong className="jv-status" data-progress={progress} role="status">{progressLabel[progress]}</strong>
            {registration.teamId && <span>{rosterSize} joined · {minSize} required</span>}
          </div>
          {registration.teamId ? <>
            <progress aria-label="Minimum team size" max={minSize} value={Math.min(minSize,rosterSize)} />
            <p>{!open ? "Roster locked" : rosterHint(rosterSize,minSize,maxSize)}
              {entered && !registration.captain && " · Your captain takes team quizzes."}</p>
            <Link className="entry-team" href={`/teams/${registration.teamId}`}>
              <Icon name="users" />{open && progress==="incomplete" ? "Complete team" : "View team"} <Icon name="arrow"/>
            </Link>
            {progress==="withdrawn" && registration.captain && enough && open &&
              <button type="button" disabled={busy} className="btn-primary" onClick={async()=>{
                await run(()=>submitCompetitionTeamRegistration(registration.teamId!), "Team registered.");
              }}>Register again</button>}
          </> : <p>{registration.submitted ? "Your answers have been received." : "Your place is confirmed."}</p>}
          {open && entered && !registration.submitted && (!registration.teamId || registration.captain) &&
            <button type="button" className="entry-withdraw" disabled={busy} onClick={async()=>{
              if (!window.confirm(registration.teamId ? "Withdraw the entire team from this competition?" : "Withdraw your registration?")) return;
              await run(()=>withdrawCompetitionRegistration(registration.registrationId), "Registration withdrawn.");
              setMode("menu");
            }}>Withdraw {registration.teamId ? "team" : "registration"}</button>}
        </div>
      ) : !open ? (
        <p className="mt-2 text-sm text-ink-500">The entry window has ended.</p>
      ) : mode === "menu" ? (
        <>
          <button
            type="button"
            onClick={() => setMode("solo")}
            disabled={!options.solo}
            className="btn-primary mt-4 min-h-[52px] w-full justify-center text-base disabled:hidden"
          >
            Register solo <Icon name="arrow" className="h-4 w-4" />
          </button>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {options.createTeam && (
              <button type="button" onClick={() => setMode("create")} className="btn-outline-blue min-h-[44px] justify-center text-sm">
                <Icon name="plus" className="h-4 w-4" /> Create a Team
              </button>
            )}
            {options.joinTeam && (
              <button type="button" onClick={() => setMode("join")} className="btn-ghost min-h-[44px] justify-center text-sm font-bold">
                <Icon name="users" className="h-4 w-4" /> Join a Team
              </button>
            )}
          </div>
        </>
      ) : mode === "solo" ? (
        <div className="mt-4 rounded-xl border border-surface-border p-4">
          <p className="text-sm font-bold text-ink-800">Enter as an individual</p>
          <p className="mt-1 text-sm text-ink-500">
            This registers you on JAVLIN for {opportunity.title}. You can withdraw until the
            deadline.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await run(() => registerForCompetitionSolo(opportunity.id), "You're registered.");
            }}
            className="btn-primary mt-3 min-h-[48px] w-full justify-center"
          >
            {busy ? "Registering…" : "Join Solo"}
          </button>
          <button type="button" onClick={() => setMode("menu")} className="mt-2 text-xs font-bold text-ink-500 hover:underline">
            Back
          </button>
        </div>
      ) : mode === "create" ? (
        <form
          className="mt-4 rounded-xl border border-surface-border p-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!teamName.trim()) {
              setNotice("Give the team a name first.");
              return;
            }
            const ok = await run(
              () => createCompetitionTeam(opportunity.id, teamName.trim()),
              "Team created."
            );
            if (ok) {
              setTeamName("");
              setMode("menu");
            }
          }}
        >
          <label className="field-label" htmlFor="team-name">Team name</label>
          <input
            id="team-name"
            value={teamName}
            onChange={(event) => setTeamName(event.target.value)}
            className="field-input"
            placeholder="e.g. Quantum Leap"
            maxLength={60}
          />
          <p className="mt-1 text-xs text-ink-500">
            {opportunity.title} · you become the captain.
            {opportunity.maxTeamSize ? ` Up to ${opportunity.maxTeamSize} members.` : ""}
          </p>
          <p className="mt-1 text-xs text-ink-600">Registration is automatic at {minSize} {minSize === 1 ? "member" : "members"}, including you.</p>
          <button type="submit" disabled={busy} className="btn-primary mt-3 min-h-[48px] w-full justify-center">
            {busy ? "Creating…" : "Create Team"}
          </button>
          <button type="button" onClick={() => setMode("menu")} className="mt-2 text-xs font-bold text-ink-500 hover:underline">
            Back
          </button>
        </form>
      ) : (
        <div className="mt-4 space-y-4">
          <form
            className="rounded-xl border border-surface-border p-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!code.trim()) {
                setNotice("Enter the team code you were given.");
                return;
              }
              const ok = await run(() => joinCompetitionTeamByCode(code.trim(), opportunity.id), "You joined the team.");
              if (ok) {
                setCode("");
                setMode("menu");
              }
            }}
          >
            <label className="field-label" htmlFor="team-code">Join with Team Code</label>
            <div className="flex gap-2">
              <input
                id="team-code"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                className="field-input flex-1 tracking-widest"
                placeholder="JAVLIN-XXXXX"
                autoComplete="off"
              />
              <button type="submit" disabled={busy} className="btn-secondary min-h-[44px] px-4 text-sm">
                Join
              </button>
            </div>
            <p className="mt-1.5 text-xs text-ink-500">
              A private code adds you immediately. Requests below need captain approval.
            </p>
          </form>

          <div>
            <p className="field-label">Teams looking for members</p>
            {discoverable.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-surface-border p-4 text-sm text-ink-500">
                No team for this competition is recruiting right now. Create one instead.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {discoverable.map((team) => {
                  const requested = requestedTeamIds.includes(team.id);
                  return (
                    <li key={team.id} className="rounded-xl border border-surface-border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink-900">{team.name}</p>
                          <p className="text-xs text-ink-500">
                            {team.memberCount} member{team.memberCount === 1 ? "" : "s"}
                            {team.placesAvailable !== null ? ` · ${team.placesAvailable} place${team.placesAvailable === 1 ? "" : "s"} left` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={requested || busy}
                          onClick={async () => {
                            setBusy(true);
                            const result = await requestToJoinCompetitionTeam(team.id);
                            if (result.error) setNotice(result.error);
                            else {
                              cue("team");
                              setRequestedTeamIds((ids) => [...ids, team.id]);
                              setNotice(
                                result.data?.status === "already_member"
                                  ? "You are already on that team."
                                  : "Request sent to the captain."
                              );
                              await refreshRegistration();
                            }
                            setBusy(false);
                          }}
                          className="btn-outline-blue min-h-[40px] px-3 text-xs disabled:opacity-60"
                        >
                          {requested ? "Request sent" : "Request to Join"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-2 text-[11px] text-ink-500">
              Only the team name and how many places are left are shown — a roster is never public.
            </p>
          </div>

          <button type="button" onClick={() => setMode("menu")} className="text-xs font-bold text-ink-500 hover:underline">
            Back
          </button>
        </div>
      )}

      {!entered && open && countdown.tone !== "none" && (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-ink-500">
          <Icon name="clock" className="h-3.5 w-3.5" />
          {countdown.text}
        </p>
      )}

      {notice && (
        <p role="status" className="mt-3 rounded-lg bg-surface-soft px-3 py-2 text-xs font-semibold text-ink-700">
          {notice}
        </p>
      )}
    </section>
    <RoundTracker roundJump={roundJump} key={registration?.registrationId ?? "none"} rounds={opportunity.rounds ?? []}
      registrationId={entered ? registration?.registrationId : undefined}
      entryMessage={authLoading || !registrationLoaded ? "Checking…" : registrationError ? "Status unavailable" :
        !user ? "Sign in to check" : progress ? progressLabel[progress] : "Not registered"}/>
    </>
  );
}
