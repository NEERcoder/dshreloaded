import { useEffect, useState } from "react";
import { Link, useLocation } from "../lib/router";
import Icon from "./Icon";
import PackIcon from "./ui/Icon";
import { SECTION_TABS, activeSectionTab } from "../lib/sidebarNav";
import { showMobileSectionBar } from "../lib/listCta";

function isEditableFocused() {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement)) return false;
  return (
    focused.tagName === "INPUT" ||
    focused.tagName === "TEXTAREA" ||
    focused.tagName === "SELECT" ||
    focused.isContentEditable
  );
}

export default function MobileSectionBar() {
  const { path } = useLocation();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const shrunk = viewport.height < window.innerHeight - 120 || viewport.height < window.innerHeight * 0.75;
      setKeyboardOpen(shrunk && isEditableFocused());
    };
    viewport.addEventListener("resize", update);
    update();
    return () => viewport.removeEventListener("resize", update);
  }, []);

  if (!showMobileSectionBar(path)) return null;

  const activeId = activeSectionTab(path)?.id ?? null;

  return (
    <nav
      className={`mobile-section-bar md:hidden${keyboardOpen ? " is-keyboard-hidden" : ""}`}
      aria-label="Sections"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      {SECTION_TABS.map((tab) => {
        const isActive = activeId === tab.id;
        const label = tab.id === "all" ? "Home" : tab.label;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={`mobile-section-tab${isActive ? " is-active" : ""}`}
          >
            <span className="mobile-section-tab__pill">
              {tab.pack ? (
                <PackIcon name={tab.pack} filled={isActive} size={22} className="mobile-section-tab__icon" aria-hidden="true" />
              ) : (
                <Icon name={tab.icon} className="mobile-section-tab__icon" strokeWidth={2} aria-hidden="true" />
              )}
              <span className="mobile-section-tab__label">{label}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
