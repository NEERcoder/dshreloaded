import { Link } from "../../lib/router";
import { deadlineInstant, formatDeadlineCountdown } from "../../lib/deadline";
import { monogramFor, monogramTone } from "../../lib/dashboard";

export type SavedListingView = {
  id: string;
  title: string | null;
  organization: string | null;
  deadline: string | null;
  deadlineAt: string | null;
  missing: boolean;
};

type Props = {
  items: SavedListingView[];
  loading: boolean;
  error: string | null;
  now: number;
  onRetry: () => void;
  onRemove: (id: string, title?: string | null) => void;
};

/** Saved opportunities on this device, with real titles, deadlines and a remove action. */
export default function SavedListingsPanel({ items, loading, error, now, onRetry, onRemove }: Props) {
  return (
    <section className="dash-card" aria-labelledby="dash-saved-title">
      <div className="dash-card__head">
        <div>
          <h2 id="dash-saved-title">Saved for later</h2>
          <p>Opportunities you bookmarked on this device, with the closing date that matters.</p>
        </div>
      </div>

      {loading ? (
        <div className="dash-skeleton" aria-busy="true" aria-label="Loading saved opportunities">
          {[0, 1, 2].map((n) => (
            <div key={n} className="dash-row">
              <div className="dash-skel" style={{ width: 36, height: 36, borderRadius: 8 }} />
              <div className="dash-row__main">
                <div className="dash-skel" style={{ width: "58%", height: 13 }} />
                <div className="dash-skel" style={{ width: "38%", height: 11, marginTop: 6 }} />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="dash-empty dash-empty--error" role="alert">
          <span className="dash-empty__icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5M12 16.5v.5" />
            </svg>
          </span>
          <b>{error}</b>
          <p>Your saved IDs are kept on this device. Retry when the connection is back.</p>
          <button type="button" className="dash-btn dash-btn--secondary dash-btn--sm" onClick={onRetry}>Retry</button>
        </div>
      ) : items.length === 0 ? (
        <div className="dash-empty">
          <span className="dash-empty__icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 4h12v17l-6-4-6 4z" />
            </svg>
          </span>
          <b>Nothing saved yet</b>
          <p>Save a competition or internship and it shows up here, next to your entries and results.</p>
          <Link href="/field" className="dash-btn dash-btn--primary dash-btn--sm">Browse competitions</Link>
        </div>
      ) : (
        <div className="dash-rows">
          {items.map((item) => {
            if (item.missing) {
              return (
                <div key={item.id} className="dash-row">
                  <span className="dash-mono dash-mono--c" aria-hidden="true">—</span>
                  <div className="dash-row__main">
                    <b>No longer available</b>
                    <span>This listing was removed by its organiser.</span>
                  </div>
                  <button
                    type="button"
                    className="dash-row__action"
                    aria-label="Remove unavailable listing from saved"
                    onClick={() => onRemove(item.id)}
                  >
                    Remove
                  </button>
                </div>
              );
            }
            const title = item.title || "Untitled listing";
            const instant = deadlineInstant(item.deadlineAt, item.deadline);
            const countdown = formatDeadlineCountdown(instant, now);
            const closing = countdown.tone === "soon" || countdown.tone === "urgent";
            return (
              <div key={item.id} className="dash-row">
                <span className={`dash-mono dash-mono--${monogramTone(title)}`} aria-hidden="true">
                  {monogramFor(title)}
                </span>
                <div className="dash-row__main">
                  <b>{title}</b>
                  <span>{item.organization || "Organisation not listed"}</span>
                </div>
                <span className={`dash-pill ${closing ? "dash-pill--soon" : countdown.tone === "closed" ? "dash-pill--neutral" : "dash-pill--live"}`}>
                  {countdown.text}
                </span>
                <Link href={`/opportunities/${item.id}`} className="dash-row__action" aria-label={`Open ${title}`}>
                  Open
                </Link>
                <button
                  type="button"
                  className="dash-row__remove"
                  aria-label={`Remove ${title} from saved`}
                  onClick={() => onRemove(item.id, title)}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
