import type { StudentProfileRecord } from "./dataAccess";

// A single catalogue drives the inbox, foreground notices, filters and links.
export const activity = {
  event_pass:["Events","Your ticket is ready","View ticket"],
  chat_message: ["Messages", "New message", "Open chat"],
  connection_request: ["Circle", "Connection request", "Review request"],
  connection_accepted: ["Circle", "Connection accepted", "View connection"],
  registered: ["Competitions", "Registration complete", "View competition"],
  incomplete: ["Competitions", "Registration incomplete", "Check team size"],
  withdrawn: ["Competitions", "Registration withdrawn", "View competition"],
  round_live: ["Competitions", "Round is live", "Open round"],
  round_submitted: ["Competitions", "Round submitted", "View submission status"],
  round_qualified: ["Competitions", "Shortlisted for the next round", "View competition"],
  round_completed: ["Competitions", "Round complete", "View competition"],
  round_not_selected: ["Competitions", "Not qualified for the next round", "View competition"],
  applied: ["Internships", "Application submitted", "View applications"],
  application_under_review: ["Internships", "Application under review", "View applications"],
  application_shortlisted: ["Internships", "You’ve been shortlisted", "View applications"],
  application_selected: ["Internships", "You’ve been selected", "View applications"],
  application_rejected: ["Internships", "Application not selected", "View applications"],
  application_withdrawn: ["Internships", "Application withdrawn", "View applications"],
  team_request: ["Teams", "New request to join your team", "Review request"],
  team_invite: ["Teams", "Team invitation", "View invitation"],
  team_approved: ["Teams", "Team request approved", "Open team"],
  team_rejected: ["Teams", "Team request declined", "Find another team"],
  team_captain: ["Teams", "You’re the new team captain", "Manage team"],
  assessment_scheduled: ["Assessments", "New assessment scheduled", "View details"],
  assessment_submitted: ["Assessments", "Assessment submitted", "View submission"],
  assessment_results: ["Assessments", "Results released", "View results"],
  appeal_resolved: ["Assessments", "Review request resolved", "View decision"],
} as const;

export type NotificationType = keyof typeof activity;
export type ActivityGroup = (typeof activity)[NotificationType][0];

export type NotificationRow = {
  id: string;
  userId: string;
  type: NotificationType;
  actorUserId: string | null;
  connectionId: string | null;
  request: "pending" | "accepted" | null;
  subject: string;
  destination: string | null;
  readAt: string | null;
  createdAt: string;
};

export function mapNotificationRow(row: Record<string, unknown>): NotificationRow | null {
  const type = String(row.type) as NotificationType;
  if (!Object.prototype.hasOwnProperty.call(activity, type)) return null;
  const connection = row.student_connections as Record<string, unknown> | null;
  const status = connection?.status;
  const incoming = type === "connection_request" && !!row.connection_id &&
    connection?.recipient_user_id === row.user_id && connection?.requester_user_id === row.actor_user_id;
  return {
    request: incoming && (status === "pending" || status === "accepted") ? status : null,
    id: String(row.id),
    userId: String(row.user_id),
    type,
    actorUserId: row.actor_user_id ? String(row.actor_user_id) : null,
    connectionId: row.connection_id ? String(row.connection_id) : null,
    subject: String(row.subject ?? "").trim(),
    destination: row.destination ? String(row.destination) : null,
    readAt: row.read_at ? String(row.read_at) : null,
    createdAt: String(row.created_at),
  };
}

export function describeNotification(row: NotificationRow, actor?: StudentProfileRecord, privateName?: string) {
  const [group, title, action] = activity[row.type];
  const id = row.destination && /^[a-f0-9-]{36}$/i.test(row.destination) ? row.destination : null;
  const href = group==="Events"?"/tickets":group==="Messages" ? id ? "/messages?room="+id : "/messages"
    : group === "Circle" ? "/circle/connections"
    : group === "Teams" ? id && row.type !== "team_rejected" ? "/teams/" + id : "/crew"
    : group === "Competitions" ? id ? "/opportunities/" + id : "/opportunities/competitions"
    : group === "Assessments" ? id ? "/assessment/" + id : "/assessments"
    : "/applications";
  const who = actor?.fullName || privateName || (row.actorUserId && group === "Circle" ? "A student" : "");
  const detail = [who, row.subject].filter(Boolean).join(" · ");
  return {
    id: row.id, type: row.type, createdAt: row.createdAt, read: !!row.readAt, actor: actor ?? null,
    group, title, action, href, detail, actorId:row.actorUserId, connectionId:row.connectionId, request:row.request,
  };
}

export type NotificationRecord = ReturnType<typeof describeNotification>;

export function assembleNotifications(rows: NotificationRow[], profiles: StudentProfileRecord[], peerNames: Record<string,string> = {}) {
  const actors = new Map(profiles.map(profile => [profile.userId, profile]));
  return rows.map(row => describeNotification(row, actors.get(row.actorUserId ?? ""), peerNames[row.actorUserId ?? ""]));
}

export function filterActivity(rows: NotificationRecord[], filter: string, term: string) {
  const tokens = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  const words = tokens(term);
  return rows.filter(row => {
    if (filter === "Unread" ? row.read : filter !== "All" && filter !== row.group) return false;
    const summary = tokens([row.group, row.title, row.detail, row.action].join(" "));
    return words.every(word => summary.some(token => token.startsWith(word)));
  });
}
