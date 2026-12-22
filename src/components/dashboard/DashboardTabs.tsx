import { useRef, type KeyboardEvent } from "react";

export type DashboardTabId = "overview" | "entries" | "saved" | "results";

export type DashboardTab = {
  id: DashboardTabId;
  label: string;
  count?: number;
};

type Props = {
  tabs: DashboardTab[];
  active: DashboardTabId;
  onChange: (id: DashboardTabId) => void;
};

/** Padded tab strip for the dashboard panels, with roving focus. */
export default function DashboardTabs({ tabs, active, onChange }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    event.preventDefault();
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div className="dash-tabs" role="tablist" aria-label="Dashboard sections">
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`dash-tab-${tab.id}`}
            aria-controls={`dash-panel-${tab.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="dash-tab"
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {tab.label}
            {typeof tab.count === "number" ? <span className="dash-tab__count">{tab.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
