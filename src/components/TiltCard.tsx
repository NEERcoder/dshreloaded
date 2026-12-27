import type { ReactNode } from "react";

/** Keeps the existing card's layout stable while a pointer crosses its content. */
export default function TiltCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={className}><div className="h-full w-full">{children}</div></div>;
}
