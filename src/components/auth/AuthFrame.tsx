import type { ReactNode } from "react";
import BrandMark from "../BrandMark";
import "./auth.css";

export default function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="auth-screen" aria-labelledby="account-title">
      <div className="auth-panel">
        <header>
          <span><BrandMark /></span>
          <h1 id="account-title">{title}</h1>
        </header>
        <div className="auth-body">{children}</div>
      </div>
    </section>
  );
}
