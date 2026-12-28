import FieldProblem, { fieldHelp } from "./FieldProblem";
import { useState, type ReactNode } from "react";

type PasswordFieldProps = {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  helperText?: string;
  problem?: string;
  action?: ReactNode;
};

/**
 * Password input with a show/hide toggle. Styled with the shared
 * `field-label` / `field-input` classes so it matches every other form on
 * the site.
 */
export default function PasswordField({
  id,
  label = "Password",
  value,
  onChange,
  disabled,
  autoComplete = "current-password",
  placeholder = "••••••••",
  required,
  helperText,
  problem,
  action,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {action}
      </div>
      <div className="password-entry relative mt-1.5">
        <input
          id={id}
          {...fieldHelp(id,problem,helperText)}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required={required}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="field-input !mt-0 !pr-16 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          disabled={disabled}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-controls={id}
          className="absolute inset-y-0 right-0 w-14 text-xs font-bold text-brand-blue disabled:opacity-60"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      <FieldProblem id={id} problem={problem}/>
      {helperText && <p className="auth-assist" id={id + "-hint"}>{helperText}</p>}
    </div>
  );
}
