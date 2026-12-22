import type { DashboardStep } from "../../lib/dashboard";
import { summarizeSteps } from "../../lib/dashboard";

type Props = {
  steps: DashboardStep[];
  onAction: (action: DashboardStep["action"]) => void;
};

const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Profile strength ring plus the "next up" checklist that moves it. */
export default function ProfileStrength({ steps, onAction }: Props) {
  const summary = summarizeSteps(steps);
  const pending = steps.filter((step) => !step.done);
  const offset = RING_CIRCUMFERENCE * (1 - summary.percent / 100);

  return (
    <section className="dash-card" aria-labelledby="dash-strength-title">
      <div className="dash-strength">
        <div className="dash-ring" role="img" aria-label={`Profile strength ${summary.percent} percent, ${summary.done} of ${summary.total} steps done`}>
          <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
            <circle cx="42" cy="42" r={RING_RADIUS} fill="none" stroke="#E6ECF3" strokeWidth="8" />
            <circle
              className="dash-ring__value"
              cx="42"
              cy="42"
              r={RING_RADIUS}
              fill="none"
              stroke="#FF7A30"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={offset}
            />
          </svg>
          <b>{summary.percent}%</b>
        </div>
        <div className="dash-strength__copy">
          <h2 id="dash-strength-title">Profile strength</h2>
          <p>
            {pending.length === 0
              ? "Every step is done. Your profile is complete."
              : `${summary.done} of ${summary.total} done · ${pending.length} ${pending.length === 1 ? "step" : "steps"} left`}
          </p>
        </div>
      </div>

      {pending.length > 0 ? (
        <div className="dash-steps" aria-label="Next up">
          <p className="dash-steps__label">Next up</p>
          {pending.map((step) => (
            <button key={step.key} type="button" className="dash-step" onClick={() => onAction(step.action)}>
              <span className="dash-step__dot" aria-hidden="true" />
              <span className="dash-step__text">
                <span className="dash-step__label">{step.label}</span>
                <span className="dash-step__hint">{step.hint}</span>
              </span>
              <span className="dash-step__gain" aria-hidden="true">+ step</span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
