import { createContext, useContext, type ReactNode } from "react";
import Footer from "./Footer";
import Navbar from "./Navbar";
import { usePageMeta } from "../hooks/usePageMeta";
import { useLocation } from "../lib/router";
import {
  isFeedScrollRoot,
  isSectionCanvasRoot,
  isSectionTabPath,
} from "../lib/sidebarNav";

type PageShellProps = {
  children: ReactNode;
  title: string;
  description?: string;
  image?:string|null;
  schema?:object;
  noIndex?:boolean;
  // Retained so the ~30 call sites keep compiling. The page canvas has no
  // texture now, so the value is accepted and ignored rather than deleted here.
  backgroundPreset?: string;
};

/**
 * Set by the shared shell (App.tsx) around a page rendered alongside the
 * persistent section row. Its navbar, canvas and footer are suppressed because
 * the shell already provides them; only required fixed-navbar clearance remains.
 */
export const SectionShellContext = createContext(false);

export function useInSectionShell(): boolean {
  return useContext(SectionShellContext);
}

export default function PageShell({ children, title, description, image, schema, noIndex }: PageShellProps) {
  const inShell = useInSectionShell();
  const { path, search } = useLocation();
  usePageMeta({ title, description, image, schema, noIndex });
  // The shared shell owns the seven-tab row and its navbar clearance.
  const showsTabs = isSectionTabPath(path);
  // Legacy section surfaces such as Pulse and Hackathons keep their navy canvas
  // without appearing in the primary navigation.
  const navySection = isSectionCanvasRoot(path);
  // Below `lg` there is no shell, so this layout owns the locked feed scroll
  // outright: the same classes the shell adds on desktop, applied here.
  const feedLocked = isFeedScrollRoot(path, search);

  if (inShell) {
    // The shell already supplies the canvas, the navbar and the footer, and it
    // owns the single <main>. Only the fixed-navbar clearance stays here so the
    // page never sits underneath the top bar — and when the shell drew the tab
    // row above this content, that row already carries the clearance.
    //
    // `feed-chain` is the link that lets a locked section page hand its height
    // down from <main> to the card column. It is inert on every other page.
    return <div className={`feed-chain${showsTabs ? "" : " pt-16 sm:pt-20"}`}>{children}</div>;
  }

  return (
    <div
      className={`page-canvas relative min-h-screen isolate${navySection ? " navy-canvas" : ""}${
        feedLocked ? " shell-sections shell-locked feed-locked" : path === "/circle" ? " shell-sections circle-root" : ""
      }`}
    >
      <div className={`shell-chain relative z-10${feedLocked ? " flex flex-col" : ""}`}>
        <Navbar />
        <main id="main-content" tabIndex={-1} className={`feed-chain${showsTabs ? "" : " pt-16 sm:pt-20"}${navySection ? " section-navy" : ""}`}>
          {children}
        </main>
        {feedLocked ? null : <Footer />}
      </div>
    </div>
  );
}
