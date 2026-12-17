import { useState } from "react";
import { authInput } from "../auth/authStyles";
import { RESUME_LIMITS } from "../../lib/resume/schema";

/** Type a skill, press Enter or comma. Chips can be removed. Duplicates are ignored. */
export default function TagInput({
  id, label, values, onChange, placeholder,
}: { id: string; label: string; values: string[]; onChange: (next: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");

  const commit = (raw: string) => {
    const parts = raw.split(",").map((p) => p.trim().slice(0, RESUME_LIMITS.skillName)).filter(Boolean);
    if (!parts.length) return;
    const next = [...values];
    for (const p of parts) {
      if (next.length >= RESUME_LIMITS.skillsPerGroup) break;
      if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
    }
    onChange(next);
    setDraft("");
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink-700">{label}</label>
      {values.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {values.map((v) => (
            <li key={v} className="inline-flex items-center gap-1 rounded-full bg-brand-blue-soft py-0.5 pl-2.5 pr-1 text-[12.5px] font-semibold text-ink-900">
              {v}
              <button
                type="button"
                onClick={() => onChange(values.filter((x) => x !== v))}
                aria-label={`Remove ${v}`}
                className="flex h-6 w-6 items-center justify-center rounded-full text-ink-500 hover:bg-white hover:text-brand-red-ink"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && values.length) {
            onChange(values.slice(0, -1));
          }
        }}
        onBlur={() => commit(draft)}
        placeholder={placeholder}
        maxLength={RESUME_LIMITS.skillName * 3}
        className={authInput}
        enterKeyHint="done"
      />
    </div>
  );
}
