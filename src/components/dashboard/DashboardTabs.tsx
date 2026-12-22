import { useRef, type KeyboardEvent } from "react";
import Icon from "../Icon";
import PackIcon from "../ui/Icon";

export type DashboardTabId = "overview" | "entries" | "saved" | "results" | "badges";

export type DashboardTab = {
  id: DashboardTabId;
  label: string;
  count?: number;
};

const PACK_TAB_ICONS: Partial<Record<DashboardTabId, "dashboard" | "competitions" | "achievements">> = {
  overview: "dashboard",
  entries: "competitions",
  badges: "achievements",
};

const LEGACY_TAB_ICONS: Partial<Record<DashboardTabId, "bookmark" | "trophy">> = {
  saved: "bookmark",
  results: "trophy",
};

type Props = {
  tabs: DashboardTab[];
  active: DashboardTabId;
  onChange: (id: DashboardTabId) => void;
};

export default function DashboardTabs({ tabs, active, onChange }: Props) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === active);
    if (index < 0) return;
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    const target = tabs[next];
    onChange(target.id);
    refs.current[next]?.focus();
  }

  return (
    <div className="dash-tabs" role="tablist" aria-label="Dashboard views" onKeyDown={onKeyDown}>
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(node) => { refs.current[index] = node; }}
            type="button"
            role="tab"
            id={`dash-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`dash-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            className={`dash-tab dash-tab--${tab.id}`}
            onClick={() => onChange(tab.id)}
          >
            <span className="dash-tab__icon" aria-hidden="true">
              {PACK_TAB_ICONS[tab.id] ? (
                <PackIcon name={PACK_TAB_ICONS[tab.id]!} className="h-full w-full" />
              ) : LEGACY_TAB_ICONS[tab.id] ? (
                <Icon name={LEGACY_TAB_ICONS[tab.id]!} className="h-full w-full" />
              ) : null}
            </span>
            <span>{tab.label}</span>
            {typeof tab.count === "number" && tab.count > 0 ? (
              <span className="dash-tab__count">{tab.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
