import { type ReactNode, type MouseEvent } from "react";
import { Link } from "../lib/router";

type MagneticButtonProps = {
  href?: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  variant?: "primary" | "secondary" | "ghost" | "outline";
  ariaLabel?: string;
};

export default function MagneticButton({
  href,
  onClick,
  children,
  className = "",
  variant = "primary",
  ariaLabel,
}: MagneticButtonProps) {
  const variantClasses = {
    primary: "btn-primary shadow-card hover:shadow-lift active:scale-[0.97]",
    secondary: "btn-secondary shadow-card hover:shadow-lift active:scale-[0.97]",
    ghost: "btn-ghost active:scale-[0.97]",
    outline: "btn-outline-blue active:scale-[0.97]",
  }[variant];

  return (
    <div className={`inline-block ${className}`}>
      {href ? (
        <Link href={href} className={variantClasses} aria-label={ariaLabel}>
          {children}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={variantClasses} aria-label={ariaLabel}>
          {children}
        </button>
      )}
    </div>
  );
}
