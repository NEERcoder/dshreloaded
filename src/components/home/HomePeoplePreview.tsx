import { useEffect, useState } from "react";
import { Link } from "../../lib/router";
import { useAuth } from "../../context/AuthContext";
import Icon from "../Icon";
import CircleSuggestedProfiles from "../circle/CircleSuggestedProfiles";
import { StudentAvatar } from "../circle/StudentCard";
import {
  acceptConnectionRequest,
  cancelConnectionRequest,
  getConnectionStates,
  getStudentDirectory,
  sendConnectionRequest,
  type ConnectionRef,
  type StudentProfileRecord,
} from "../../lib/dataAccess";

type ConnectionAction = "send" | "accept" | "cancel";

export default function HomePeoplePreview() {
  const { user, loading: authLoading } = useAuth();
  const [students, setStudents] = useState<StudentProfileRecord[]>([]);
  const [connections, setConnections] = useState<Record<string, ConnectionRef>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ id: string; action: ConnectionAction } | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setStudents([]);
      setConnections({});
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([getStudentDirectory(24), getConnectionStates()])
      .then(([directory, states]) => {
        if (cancelled) return;
        if (directory.error) setError("Student recommendations couldn't be loaded. Please try again.");
        else {
          const candidates = (directory.data ?? []).filter((student) => student.userId !== user.id);
          for (let index = candidates.length - 1; index > 0; index -= 1) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
          }
          setStudents(candidates.slice(0, 6));
        }
        if (states.error) setError("Connection statuses couldn't be loaded. Please try again.");
        setConnections(states.data ?? {});
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Students couldn't be loaded. Please try again.");
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [authLoading, user]);

  async function handleConnection(student: StudentProfileRecord, action: ConnectionAction) {
    setBusy({ id: student.userId, action });
    const connectionId = connections[student.userId]?.connectionId;
    const result = action === "send"
      ? await sendConnectionRequest(student.userId)
      : action === "accept" && connectionId
        ? await acceptConnectionRequest(connectionId)
        : connectionId
          ? await cancelConnectionRequest(connectionId)
          : null;

    if (!result || result.error) {
      setError("That connection request couldn't be updated. Please try again.");
      setBusy(null);
      return;
    }

    const states = await getConnectionStates();
    if (states.error) setError("Connection status couldn't be refreshed. Please try again.");
    else setConnections(states.data ?? {});
    setBusy(null);
  }

  return (
    <section className="home-overview__section home-overview__people" aria-labelledby="people-you-may-know">
      <div className="home-overview__section-heading">
        <h2 id="people-you-may-know">People you may know</h2>
        <Link href="/circle">Open Circle <Icon name="arrow" className="h-3.5 w-3.5" /></Link>
      </div>

      {loading || authLoading ? (
        <div className="home-overview__people-grid" aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="home-overview__person-card">
              <span className="h-8 w-8 rounded-full skeleton-shimmer" />
              <span className="h-2.5 w-16 rounded skeleton-shimmer" />
              <span className="h-2.5 w-20 rounded skeleton-shimmer" />
              <span className="h-8 w-full rounded-lg skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : !user ? (
        <div className="home-overview__empty">
          <p>Sign in to see who's on CIRCLE.</p>
          <Link href="/login">Sign in</Link>
        </div>
      ) : error ? (
        <p role="alert" className="home-overview__error">{error}</p>
      ) : students.length === 0 ? (
        <div className="home-overview__empty">
          <p>No other student profiles are listed yet.</p>
          <Link href="/dashboard">Complete your profile</Link>
        </div>
      ) : (
        <CircleSuggestedProfiles compact>
          {students.map((student) => {
            const connection = connections[student.userId];
            const state = connection?.state ?? "none";
            const action: ConnectionAction | null =
              state === "incoming_pending" ? "accept" : state === "outgoing_pending" ? "cancel" : state === "accepted" ? null : "send";
            const label =
              state === "accepted" ? "Connected" :
              state === "incoming_pending" ? "Accept" :
              state === "outgoing_pending" ? "Requested" :
              busy?.id === student.userId ? "Sending…" : "Connect";

            return (
              <article key={student.userId} className="home-overview__person-card">
                <Link href={`/circle/${student.userId}`} className="home-overview__person-link">
                  <StudentAvatar src={student.avatarUrl} name={student.fullName} className="h-8 w-8 text-xs" />
                  <span className="home-overview__person-name">{student.fullName}</span>
                  <span className="home-overview__person-meta">{student.collegeName || student.course || "JAVLIN student"}</span>
                </Link>
                {action ? (
                  <button
                    type="button"
                    onClick={() => handleConnection(student, action)}
                    disabled={busy !== null}
                    className={`home-overview__connect${state === "outgoing_pending" ? " is-requested" : ""}`}
                  >
                    {busy?.id === student.userId ? <Icon name="loader" className="h-3.5 w-3.5 animate-spin" /> : null}
                    {label}
                  </button>
                ) : (
                  <span className="home-overview__connected"><Icon name="check" className="h-3.5 w-3.5" />{label}</span>
                )}
              </article>
            );
          })}
        </CircleSuggestedProfiles>
      )}
    </section>
  );
}
