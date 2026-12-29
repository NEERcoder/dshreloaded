import { useEffect, useState } from "react";
import { entryKey, entryLabels, loadEntries, type RoundEntries } from "../../lib/roundEntries";
import type { CompetitionRound } from "../../lib/localProvider";
import Icon from "../Icon";

type Props = {
  rounds: CompetitionRound[];
  registrationId?: string;
  entryMessage: string;
  roundJump: number;
};

export default function RoundTracker({ rounds, registrationId, entryMessage, roundJump }: Props) {
  const [selection, setSelection] = useState<string>();
  const [entries, setEntries] = useState<RoundEntries | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!registrationId) return;
    let cancelled = false;
    async function refresh(id: string) {
      if (document.hidden) return;
      try {
        const data = await loadEntries([id]);
        if (!cancelled) { setEntries(data); setError(false); }
      } catch { if (!cancelled) setError(true); }
    }
    const update = () => void refresh(registrationId);
    update();
    const timer = window.setInterval(update, 20000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("entry-change", update);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("entry-change", update);
    };
  }, [registrationId]);

  // A jump from the hero always re-opens the current round.
  useEffect(() => { setSelection(undefined); }, [roundJump]);

  if (!rounds.length) return null;
  const finished = rounds.filter(round => round.phase === "completed").length;
  const current = rounds.find(r => r.phase === "live") ?? rounds.find(r => r.phase !== "completed") ?? rounds[rounds.length-1];
  const active = selection === "" ? null : rounds.find(r => r.id === selection) ?? current;
  return (
    <section id="rounds" className="round-track" aria-label="Competition rounds">
      <header>
        <h2><Icon name="flag" /> Competition rounds</h2>
        <small>{finished} of {rounds.length} complete</small>
      </header>
      <ol>{rounds.map((round,i) => {
        const phase = round.phase;
        const status = !registrationId ? entryMessage : error ? "Status unavailable" : !entries ? "Checking entry…" :
          entryLabels[entries[entryKey(registrationId,round.id)] ?? "registered"];
        const expanded = round.id === active?.id;
        return <li key={round.id} className={phase}>
          <button type="button" aria-expanded={expanded} onClick={()=>setSelection(expanded ? "" : round.id)}>
            <span>{phase === "completed" ? <Icon name="check"/> : i+1}</span>
            <strong>{round.title || "Round " + (i+1)}</strong>
            <b>{phase === "live" ? "Live now" : phase === "completed" ? "Completed" : phase === "upcoming" ? "Upcoming" : "To be announced"}</b>
            <Icon name="chevron-down"/>
          </button>
          {expanded && <div className="round-info">
            {round.details && <p>{round.details}</p>}
            <div role="status">Your entry <strong className="jv-status" data-progress={status === "Registration incomplete" ? "incomplete" : status.toLowerCase()}>{status}</strong></div>
          </div>}
        </li>;
      })}</ol>
    </section>
  );
}
