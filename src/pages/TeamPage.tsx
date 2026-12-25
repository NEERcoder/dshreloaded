import { cue } from "../lib/feedback";
import { progressLabel, progressOf, rosterHint } from "../lib/competitionProgress";
import { useEffect, useState } from "react";
import PageShell from "../components/PageShell";
import { Link, useLocation } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import Icon from "../components/Icon";
import {
  getCompetitionTeam, getMyCompetitionRegistration, type MyCompetitionRegistration, type OpportunityRecord,
  getOpportunityById,
  isListingOpen,
  leaveCompetitionTeam,
  removeCompetitionTeamMember,
  transferCompetitionTeamCaptain,
  closeCompetitionTeam,
  requestToJoinCompetitionTeam,
  getMyJoinRequestStatus,
  getPendingTeamJoinRequests,
  approveCompetitionTeamJoinRequest,
  rejectCompetitionTeamJoinRequest,
  instagramProfileUrl,
  type CompetitionTeamRecord,
  type CompetitionTeamMemberRecord,
  type CompetitionTeamJoinRequestRecord,
} from "../lib/dataAccess";

export default function TeamPage({ teamId }: { teamId: string }) {
  const { user, loading: authLoading } = useAuth();
  const { navigate } = useLocation();

  const [team, setTeam] = useState<CompetitionTeamRecord | null>(null);
  // The competition's own deadline locks every roster under it. The database
  // enforces that; this is what stops the page offering a button that would
  // simply come back as an error.
  const [listing, setListing] = useState<OpportunityRecord | null>(null);
  const [entry, setEntry] = useState<MyCompetitionRegistration | null>(null);
  const rosterLocked = !listing || !isListingOpen(listing) || team?.status !== "active";
  const minSize = listing?.minTeamSize ?? 1;
  const maxSize = listing?.maxTeamSize;
  const full = !!maxSize && (team?.memberCount ?? 0) >= maxSize;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Pending join requests (captain only)
  const [requests, setRequests] = useState<CompetitionTeamJoinRequestRecord[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);

  // Non-member join request status
  const [myRequestStatus, setMyRequestStatus] = useState<"none" | "pending" | "approved" | "rejected" | "member">("none");
  const [requestingJoin, setRequestingJoin] = useState(false);

  // Code copy/share
  const [copied, setCopied] = useState(false);

  // Confirmation prompts
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDisband, setConfirmDisband] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmTransfer, setConfirmTransfer] = useState<string | null>(null);

  // Redirect anon users to login — security gate
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { replace: true });
    }
  }, [authLoading, user, navigate]);

  async function load() {
    if (!team) setLoading(true);
    setError(null);
    const result = await getCompetitionTeam(teamId, user?.id);
    if (result.error) setError(result.error);
    else setTeam(result.data);
    setLoading(false);
  }

  async function loadRequests(isCaptain: boolean) {
    if (!isCaptain) {
      setRequests([]);
      setRequestsError(null);
      return;
    }

    if (!requests.length) setRequestsLoading(true);
    setRequestsError(null);

    const res = await getPendingTeamJoinRequests(teamId);

    if (res.error) {
      setRequestsError(res.error);
      setRequests([]);
    } else {
      setRequests(res.data ?? []);
    }

    setRequestsLoading(false);
  }

  async function loadMyRequestStatus(isMember: boolean) {
    if (isMember) {
      setMyRequestStatus("member");
      return;
    }

    const res = await getMyJoinRequestStatus(teamId);
    if (res.error) {
      setActionError(res.error);
      setMyRequestStatus("none");
      return;
    }

    setMyRequestStatus(res.data ?? "none");
  }

  useEffect(() => {
    setTeam(null);
    setEntry(null);
    setListing(null);
    setRequests([]);
    setRequestsError(null);
    setMyRequestStatus("none");
    setError(null);

    if (user) {
      void load();
    }
  }, [teamId, user]);

  useEffect(() => {
    if (!team) return;
    const id = team.competitionId;
    let cancelled = false;
    void Promise.all([getOpportunityById(id), getMyCompetitionRegistration(id)]).then(([opp,reg])=>{
      if (cancelled) return;
      setListing(opp.data);
      setEntry(reg.data?.teamId===team.id ? reg.data : null);
    });
    return () => { cancelled=true; };
  }, [team]);

  useEffect(() => {
    if (!user || !team) return;
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange",refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange",refresh); };
  }, [teamId, user?.id, !!team]);

  useEffect(() => {
    if (!team || !user) return;
    const isCaptain = team.captainUserId === user.id;
    const isMember = team.members.some((m) => m.userId === user.id);
    loadRequests(isCaptain);
    loadMyRequestStatus(isMember);
  }, [team, user]);

  async function copyCode() {
    if (!team?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(team.inviteCode);
      cue("copy");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { setActionError("Select the team code and copy it manually."); }
  }

  async function shareTeam() {
    if (!team) return;
    const text = `Join my team "${team.name}" for ${team.competitionTitle}!\nTeam code: ${team.inviteCode}\nJoin here: ${window.location.origin}/opportunities/${team.competitionId}#registration`;
    if (navigator.share) {
      try { await navigator.share({ title: team.name, text }); return; } catch (e) { if (e instanceof Error && e.name==="AbortError") return; }
    }
    try { await navigator.clipboard.writeText(text); cue("copy"); } catch { setActionError("Select the code to share it manually."); return; }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleRequestJoin() {
    setRequestingJoin(true);
    setActionError(null);
    const result = await requestToJoinCompetitionTeam(teamId);
    setRequestingJoin(false);
    if (result.error) {
      setActionError(result.error);
    } else if (result.data?.status === "sent") {
      setMyRequestStatus("pending");
      setActionSuccess("Request sent! Waiting for captain approval.");
    } else if (result.data?.status === "already_pending") {
      setMyRequestStatus("pending");
      setActionSuccess("You already have a pending request.");
    } else if (result.data?.status === "already_member") {
      setMyRequestStatus("member");
      await load();
    }
  }

  async function handleApprove(requestId: string) {
    setActionError(null);
    const result = await approveCompetitionTeamJoinRequest(requestId);
    if (result.error) {
      setActionError(result.error);
    } else {
      cue("team");
      setActionSuccess("Member added.");
      await load();
    }
  }

  async function handleReject(requestId: string) {
    setActionError(null);
    const result = await rejectCompetitionTeamJoinRequest(requestId);
    if (result.error) {
      setActionError(result.error);
    } else {
      setActionSuccess("Join request rejected.");
      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      await loadRequests(true);
    }
  }

  async function handleLeave() {
    setConfirmLeave(false);
    setActionError(null);
    const result = await leaveCompetitionTeam(teamId);
    if (result.error) setActionError(result.error);
    else navigate("/dashboard");
  }

  async function handleRemove(targetUserId: string) {
    setConfirmRemove(null);
    setActionError(null);
    const result = await removeCompetitionTeamMember(teamId, targetUserId);
    if (result.error) setActionError(result.error);
    else { setActionSuccess("Member removed."); await load(); }
  }

  async function handleTransfer(newCaptainUserId: string) {
    setConfirmTransfer(null);
    setActionError(null);
    const result = await transferCompetitionTeamCaptain(teamId, newCaptainUserId);
    if (result.error) setActionError(result.error);
    else { cue("team"); setActionSuccess("Captaincy transferred."); await load(); }
  }

  async function handleDisband() {
    setConfirmDisband(false);
    setActionError(null);
    const result = await closeCompetitionTeam(teamId);
    if (result.error) setActionError(result.error);
    else navigate("/dashboard");
  }

  if (authLoading || (!user && !authLoading)) {
    return (
      <PageShell title="Team | JAVLIN" backgroundPreset="explore">
        <div className="container-px py-10 text-center text-sm font-semibold text-ink-500 animate-pulse">
          Loading…
        </div>
      </PageShell>
    );
  }

  if (loading) {
    return (
      <PageShell title="Team | JAVLIN" backgroundPreset="explore">
        <div className="container-px py-10 text-center text-sm font-semibold text-ink-500 animate-pulse">
          Loading team…
        </div>
      </PageShell>
    );
  }

  if (error || !team) {
    return (
      <PageShell title="Team not found | JAVLIN" backgroundPreset="explore">
        <div className="container-px py-10 text-center max-w-md mx-auto">
          <p className="text-sm font-bold text-brand-red-ink">{error ?? "Team not found."}</p>
          <Link href="/crew" className="btn-secondary mt-6 inline-flex">
            Back to CREW
          </Link>
        </div>
      </PageShell>
    );
  }

  const isCaptain = user?.id === team.captainUserId;
  const isMember = team.members.some((m) => m.userId === user?.id);

  return (
    <PageShell
      title={`${team.name} | JAVLIN`}
      description={`Team ${team.name} for ${team.competitionTitle}`}
      backgroundPreset="explore"
    >
      <div className="container-px jv-team">
        <nav><Link href="/crew"><Icon name="arrow-left"/> Crew</Link>
        <Link href={`/opportunities/${team.competitionId}`}>Competition <Icon name="arrow"/></Link></nav>
        <header className="team-hero">
          <div>
            <small>{team.competitionTitle}</small>
            <h1>{team.name}</h1>
            {isMember && entry && <Link className="jv-status" data-progress={progressOf(entry)}
              href={`/opportunities/${team.competitionId}#${entry.status==="registered" && listing?.rounds?.length ? "rounds" : "registration"}`}>
              {progressLabel[progressOf(entry)]} <Icon name="arrow"/>
            </Link>}
          </div>
          <div className="team-meter">
            <b>{team.memberCount} joined</b><span>{minSize} required{maxSize ? " · "+maxSize+" max" : ""}</span>
            <progress aria-label="Roster size" max={maxSize || Math.max(team.memberCount,minSize)} value={team.memberCount}/>
            <p>{!listing ? "Checking roster…" : rosterLocked ? "Roster locked" :
              entry?.status==="withdrawn" ? "Captain can re-enter on the competition page." :
              rosterHint(team.memberCount,minSize,maxSize)}</p>
          </div>
        </header>

        {/* Notifications */}
        {actionSuccess && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            <span className="inline-flex items-center gap-2">
              <Icon name="check-circle" className="h-4 w-4 shrink-0" />
              {actionSuccess}
            </span>
            <button onClick={() => setActionSuccess(null)} className="shrink-0 text-xs font-bold" aria-label="Dismiss">
              <Icon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {actionError && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-brand-red/20 bg-brand-red-soft px-4 py-3 text-sm font-bold text-brand-red-ink">
            <span className="inline-flex items-center gap-2">
              <Icon name="alert-circle" className="h-4 w-4 shrink-0" />
              {actionError}
            </span>
            <button onClick={() => setActionError(null)} className="shrink-0 text-xs font-bold" aria-label="Dismiss">
              <Icon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main layout */}
        <div className="team-layout">
          {/* Members */}
          <div className="team-main">
            <div className="card p-6">
              <h2 className="text-base font-extrabold text-ink-900">
                Members ({team.memberCount})
              </h2>
              <div className="mt-4 space-y-3">
                {team.members.length === 0 ? (
                  <p className="text-sm text-ink-500">No members yet.</p>
                ) : (
                  team.members.map((member) => (
                    <MemberRow
                      key={member.userId}
                      member={member}
                      isCaptain={isCaptain}
                      isMe={member.userId === user?.id}
                      teamCaptainId={team.captainUserId}
                      onRemove={() => setConfirmRemove(member.userId)}
                      onTransfer={() => setConfirmTransfer(member.userId)}
                      canManage={!rosterLocked}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Pending join requests — captain only */}
            {isCaptain && (
              <div className="card p-6">
                <h2 className="text-base font-extrabold text-ink-900">
                  Pending Join Requests {requests.length > 0 ? `(${requests.length})` : ""}
                </h2>
                {requestsLoading ? (
                  <p className="mt-3 text-sm text-ink-500 animate-pulse">Loading requests…</p>
                ) : requestsError ? (
                  <div className="mt-3 rounded-xl border border-brand-red/20 bg-brand-red-soft px-3 py-3">
                    <p className="text-sm font-semibold text-brand-red-ink">
                      We couldn't load join requests.
                    </p>
                    <p className="mt-1 text-xs text-brand-red-ink/80">{requestsError}</p>
                    <button
                      onClick={() => void loadRequests(true)}
                      className="mt-3 btn-outline-blue text-xs"
                    >
                      Retry
                    </button>
                  </div>
                ) : requests.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-500">No pending requests.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {rosterLocked && (
                      <p className="flex items-start gap-2 rounded-xl bg-surface-soft px-3 py-2 text-xs font-semibold text-ink-600">
                        <Icon name="lock" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        The competition deadline has passed, so this roster is locked and no request
                        can be accepted.
                      </p>
                    )}
                    {requests.map((req) => (
                      <JoinRequestRow
                        key={req.id}
                        request={req}
                        locked={rosterLocked}
                        full={full}
                        onApprove={() => handleApprove(req.id)}
                        onReject={() => handleReject(req.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Non-member join actions */}
            {!isMember && !full && team.status === "active" && !rosterLocked && (
              <div className="card p-6">
                <h2 className="text-base font-extrabold text-ink-900">Join this team</h2>
                {myRequestStatus === "pending" ? (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand-blue-soft px-3 py-2 text-sm font-semibold text-brand-blue">
                    <Icon name="clock" className="h-4 w-4 shrink-0" />
                    Request sent — waiting for captain approval.
                  </div>
                ) : myRequestStatus === "rejected" ? (
                  <div className="mt-3 space-y-3">
                    <p className="text-sm text-ink-500">Your previous request was declined. You can send a new one.</p>
                    <button
                      onClick={handleRequestJoin}
                      disabled={requestingJoin}
                      className="btn-secondary w-full justify-center disabled:opacity-60"
                    >
                      {requestingJoin ? "Sending…" : "Request to Join"}
                    </button>
                  </div>
                ) : myRequestStatus === "none" ? (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm text-ink-500">
                      Send a request to the captain, or use a private team code to join instantly.
                    </p>
                    <button
                      onClick={handleRequestJoin}
                      disabled={requestingJoin}
                      className="btn-secondary w-full justify-center disabled:opacity-60"
                    >
                      {requestingJoin ? "Sending…" : "Request to Join Team"}
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Sidebar: invite code + actions */}
          <div className="team-tools">
            {/* Show invite code only to captain + members */}
            {isMember && !full && !rosterLocked && team.inviteCode && (
              <div className="card team-share">
                <p className="text-[11px] font-black uppercase tracking-widest text-ink-500">Team Code</p>
                <p className="mt-2 text-2xl font-black tracking-widest text-ink-900 font-mono">
                  {team.inviteCode}
                </p>
                <div className="mt-3 flex gap-2">
                  <button onClick={copyCode} className="btn-outline-blue w-full justify-center text-xs">
                    <Icon name="flag" className="h-4 w-4" />
                    {copied ? "Copied!" : "Copy Code"}
                  </button>
                  <button onClick={shareTeam} className="btn-ghost w-full justify-center text-xs">
                    Share
                  </button>
                </div>
                <p className="mt-3 text-[11px] text-ink-500 leading-relaxed">
                  Private code · Anyone with it can join instantly.
                </p>
              </div>
            )}

            {/* Actions */}
            {isMember && !rosterLocked && (
              <div className="team-danger">
                {!isCaptain && (
                  <button
                    onClick={() => setConfirmLeave(true)}
                    className="btn-ghost w-full justify-center text-xs text-brand-red-ink hover:bg-brand-red-soft"
                  >
                    Leave Team
                  </button>
                )}
                {isCaptain && (
                  <button
                    onClick={() => setConfirmDisband(true)}
                    className="btn-ghost w-full justify-center text-xs text-brand-red-ink hover:bg-brand-red-soft"
                  >
                    Disband Team
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Confirmations */}
        {confirmLeave && (
          <ConfirmDialog title="Leave this team?" description={team.memberCount <= minSize ? "Leaving will make team registration incomplete." : "You will lose your team place."} confirmLabel="Leave" onConfirm={handleLeave} onCancel={() => setConfirmLeave(false)} />
        )}
        {confirmDisband && (
          <ConfirmDialog title="Disband this team?" description="This will permanently close the team. All members will lose access." confirmLabel="Disband" onConfirm={handleDisband} onCancel={() => setConfirmDisband(false)} />
        )}
        {confirmRemove && (
          <ConfirmDialog title="Remove this member?" description={team.memberCount <= minSize ? "Removing this member will make registration incomplete." : "They will lose their team place."} confirmLabel="Remove" onConfirm={() => handleRemove(confirmRemove)} onCancel={() => setConfirmRemove(null)} />
        )}
        {confirmTransfer && (
          <ConfirmDialog title="Transfer captaincy?" description="This member will become the new captain. You will become a regular member." confirmLabel="Transfer" onConfirm={() => handleTransfer(confirmTransfer)} onCancel={() => setConfirmTransfer(null)} />
        )}
      </div>
    </PageShell>
  );
}

function MemberRow({
  member, isCaptain, isMe, teamCaptainId, onRemove, onTransfer, canManage = true,
}: {
  member: CompetitionTeamMemberRecord;
  isCaptain: boolean;
  isMe: boolean;
  teamCaptainId: string;
  onRemove: () => void;
  onTransfer: () => void;
  canManage?: boolean;
}) {
  const isThisCaptain = member.userId === teamCaptainId;
  return (
    <div className="team-member flex items-center justify-between gap-3 py-2 border-b border-surface-border last:border-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-9 w-9 rounded-full bg-brand-blue-soft flex items-center justify-center text-brand-blue font-bold text-sm shrink-0">
          {member.fullName.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-ink-900 truncate">{member.fullName}</p>
            {isMe && <span className="text-xs text-ink-500">(you)</span>}
            {isThisCaptain && <span className="rounded-full bg-brand-red-soft px-2 py-0.5 text-[11px] font-bold text-brand-red-ink">Captain</span>}
          </div>
          {member.course && <p className="text-xs text-ink-500 truncate">{member.course}</p>}

          {/* Instagram arrives from get_team_member_profiles for any teammate.
              The phone is captain-only: the database returns it solely to the
              team captain, so it is null for everyone else. The isCaptain gate
              mirrors that rule in the UI; the database is the enforcement. */}
          {(member.instagramHandle || (isCaptain && member.phone)) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-ink-500">
              {member.instagramHandle && (
                <a
                  href={instagramProfileUrl(member.instagramHandle) ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand-blue hover:text-brand-blue-dark"
                >
                  <Icon name="instagram" className="h-3.5 w-3.5" />@{member.instagramHandle}
                </a>
              )}
              {isCaptain && member.phone && (
                <a
                  href={`tel:${member.phone.replace(/[^0-9+]/g, "")}`}
                  className="inline-flex items-center gap-1 text-ink-700 hover:text-brand-blue"
                >
                  <Icon name="phone" className="h-3.5 w-3.5" />
                  {member.phone}
                </a>
              )}
            </div>
          )}
        </div>
      </div>
      {isCaptain && canManage && !isThisCaptain && (
        <div className="flex gap-1.5 shrink-0">
          <button onClick={onTransfer} className="px-2 py-1 rounded-lg text-[11px] font-bold text-brand-blue bg-brand-blue-soft hover:bg-brand-blue hover:text-white transition-colors">
            Make Captain
          </button>
          <button onClick={onRemove} className="px-2 py-1 rounded-lg text-[11px] font-bold text-brand-red-ink bg-brand-red-soft hover:bg-brand-red hover:text-brand-navy transition-colors">
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

function JoinRequestRow({
  request, onApprove, onReject, locked = false, full = false,
}: {
  request: CompetitionTeamJoinRequestRecord;
  onApprove: () => void;
  onReject: () => void;
  locked?: boolean;
  full?: boolean;
}) {
  return (
    <div className="team-member flex items-center justify-between gap-3 rounded-xl border border-surface-border p-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-8 w-8 rounded-full bg-surface-soft flex items-center justify-center text-ink-500 font-bold text-sm shrink-0">
          {request.fullName.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink-900 truncate">{request.fullName}</p>
          {request.course && <p className="text-xs text-ink-500 truncate">{request.course}</p>}
        </div>
      </div>
      <div className="flex gap-2 shrink-0">
        {locked ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-500">
            <Icon name="lock" className="h-3.5 w-3.5" /> Closed
          </span>
        ) : (
          <>
            <button disabled={full} onClick={onApprove} className="disabled:bg-slate-100 disabled:text-slate-600 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors">
              {full ? "Team full" : "Approve"}
            </button>
            <button onClick={onReject} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-surface-soft text-brand-red-ink hover:bg-brand-red-soft transition-colors">
              Reject
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ConfirmDialog({ title, description, confirmLabel, onConfirm, onCancel }: {
  title: string; description: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink-900/40 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-sm rounded-2xl bg-white p-6 shadow-lift animate-fade-up">
        <h3 className="text-lg font-extrabold text-ink-900">{title}</h3>
        <p className="mt-2 text-sm text-ink-600">{description}</p>
        <div className="mt-6 flex gap-3">
          <button onClick={onCancel} className="btn-ghost flex-1 justify-center text-sm">Cancel</button>
          <button onClick={onConfirm} className="btn-primary flex-1 justify-center text-sm">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
