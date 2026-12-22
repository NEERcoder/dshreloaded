import Icon from "../Icon";
import type { DashboardStep } from "../../lib/dashboard";
import { summarizeSteps } from "../../lib/dashboard";

type Props = {
  steps: DashboardStep[];
  onAction: (action: DashboardStep["action"]) => void;
};

const RING_RADIUS = 36;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Profile strength ring plus the "next up" checklist that moves it. */
export default function ProfileStrength({ steps, onAction }: Props) {
  const summary = summarizeSteps(steps);
  const pending = steps.filter((step) => !step.done);
  const offset = RING_CIRCUMFERENCE * (1 - summary.percent / 100);

  return (
    <section className="dash-card dash-card--strength" aria-labelledby="dash-strength-title">
      <div className="dash-strength">
        <div className="dash-ring" role="img" aria-label={`Profile strength ${summary.percent} percent, ${summary.done} of ${summary.total} steps done`}>
          <svg viewBox="0 0 92 92" width="92" height="92" aria-hidden="true">
            <defs>
              <linearGradient id="dashRingGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FF7A30" />
                <stop offset="100%" stopColor="#FFC46B" />
              </linearGradient>
            </defs>
            <circle className="dash-ring__track" cx="46" cy="46" r={RING_RADIUS} fill="none" strokeWidth="8" />
            <circle
              className="dash-ring__value"
              cx="46"
              cy="46"
              r={RING_RADIUS}
              fill="none"
              stroke="url(#dashRingGrad)"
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
              ? "All steps done"
              : `${summary.done}/${summary.total} done · ${pending.length} left`}
          </p>
        </div>
      </div>

      {pending.length > 0 ? (
        <div className="dash-steps" aria-label="Next up">
          <p className="dash-steps__label">Next up</p>
          {pending.map((step, index) => (
            <button key={step.key} type="button" className="dash-step" onClick={() => onAction(step.action)}>
              <span className="dash-step__dot" aria-hidden="true" />
              <span className="dash-step__text">
                <span className="dash-step__label">{step.label}</span>
                {index === 0 ? <span className="dash-step__hint">{step.hint}</span> : null}
              </span>
              <span className="dash-step__gain" aria-hidden="true">
                <Icon name="arrow" className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
