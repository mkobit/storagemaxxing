import React, { useState } from "react";
import { AppHeader } from "./AppHeader";
import { LayoutCanvas } from "./LayoutCanvas";
import { useStore } from "@storagemaxxing/store/useStore";
import { BOMPanel } from "./BOMPanel";
import { ConstraintEditorPanel } from "./ConstraintEditorPanel";
import { OptionsPanel } from "./options/OptionsPanel";
import { Button } from "./primitives/Button";
import styles from "./App.module.css";

export const App: React.FC = () => {
  const hasHydrated = useStore((state) => state._hasHydrated);
  const [activeTab, setActiveTab] = useState<"layout" | "bom" | "options">(
    "layout",
  );

  if (!hasHydrated) {
    return <div>Loading...</div>;
  }

  return (
    <div className={styles.shell}>
      <AppHeader />
      <div className={styles.tabBar}>
        <Button
          variant="ghost"
          size="sm"
          active={activeTab === "layout"}
          data-testid="tab-layout"
          onClick={() => setActiveTab("layout")}
        >
          Layout
        </Button>
        <Button
          variant="ghost"
          size="sm"
          active={activeTab === "bom"}
          data-testid="tab-bom"
          onClick={() => setActiveTab("bom")}
        >
          BOM
        </Button>
        <Button
          variant="ghost"
          size="sm"
          active={activeTab === "options"}
          data-testid="tab-options"
          onClick={() => setActiveTab("options")}
        >
          Options
        </Button>
      </div>
      <div className={styles.workspace}>
        <ConstraintEditorPanel />
        <div
          className={
            activeTab === "layout" ? styles.panelFlex : styles.panelHidden
          }
        >
          <LayoutCanvas />
        </div>
        <div
          className={
            activeTab === "bom" ? styles.panelBlock : styles.panelHidden
          }
        >
          <BOMPanel />
        </div>
        <div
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
