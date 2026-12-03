import React, { useEffect, useId, useRef, useState } from "react";
import { AppHeader } from "./AppHeader";
import { LayoutCanvas } from "./LayoutCanvas";
import { useStore } from "@storagemaxxing/store/useStore";
import { parseSketchFromUrl } from "@storagemaxxing/store/SketchSerialization";
import { BOMPanel } from "./BOMPanel";
import { ConstraintEditorPanel } from "./ConstraintEditorPanel";
import { OptionsPanel } from "./options/OptionsPanel";
import styles from "./App.module.css";

type WorkspaceTab = "layout" | "bom" | "options";

const WORKSPACE_TABS: readonly {
  readonly id: WorkspaceTab;
  readonly label: string;
  readonly testId: string;
}[] = [
  { id: "layout", label: "Layout", testId: "tab-layout" },
  { id: "bom", label: "BOM", testId: "tab-bom" },
  { id: "options", label: "Options", testId: "tab-options" },
];

const getNextTabIndex = (key: string, index: number): number | null => {
  switch (key) {
    case "ArrowRight":
      return (index + 1) % WORKSPACE_TABS.length;
    case "ArrowLeft":
      return (index - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length;
    case "Home":
      return 0;
    case "End":
      return WORKSPACE_TABS.length - 1;
    default:
      return null;
  }
};

export const App: React.FC = () => {
  const hasHydrated = useStore((state) => state._hasHydrated);
  const loadSketch = useStore((state) => state.loadSketch);
  const hasRestoredUrlRef = useRef(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("layout");
  const baseId = useId();
  const tabRefs = useRef<
    Partial<Record<WorkspaceTab, HTMLButtonElement | null>>
  >({});

  useEffect(() => {
    if (!hasHydrated || hasRestoredUrlRef.current) {
      return;
    }
    // eslint-disable-next-line functional/immutable-data -- ref tracks one-time URL restoration across re-renders
    hasRestoredUrlRef.current = true;
    const urlSketch = parseSketchFromUrl(window.location.href);
    if (urlSketch) {
      loadSketch(urlSketch);
    }
  }, [hasHydrated, loadSketch]);

  if (!hasHydrated) {
    return <div>Loading...</div>;
  }

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const nextIndex = getNextTabIndex(event.key, index);
    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextTab = WORKSPACE_TABS[nextIndex];
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <div className={styles.shell}>
      <AppHeader />
      <div
        role="tablist"
        aria-label="Workspace views"
        className={styles.tabBar}
      >
        {WORKSPACE_TABS.map((tab, index) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                // eslint-disable-next-line functional/immutable-data -- ref callback stores DOM element references for roving keyboard focus
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              data-testid={tab.testId}
              className={styles.tab}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div className={styles.workspace}>
        {activeTab === "layout" && <ConstraintEditorPanel />}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-layout`}
          hidden={activeTab !== "layout"}
          className={
            activeTab === "layout" ? styles.panelFlex : styles.panelHidden
          }
        >
          <LayoutCanvas />
        </div>
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-bom`}
          hidden={activeTab !== "bom"}
          className={
            activeTab === "bom" ? styles.panelBlock : styles.panelHidden
          }
        >
          <BOMPanel />
        </div>
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-options`}
          hidden={activeTab !== "options"}
          className={
            activeTab === "options" ? styles.panelBlock : styles.panelHidden
          }
        >
          <OptionsPanel onStrategyApplied={() => setActiveTab("layout")} />
        </div>
      </div>
    </div>
  );
};
