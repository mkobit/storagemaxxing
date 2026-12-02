import React from "react";
import { GoldenPathSetup } from "./GoldenPathSetup";
import { Panel } from "./primitives/Panel";
import styles from "./DevToolsMenu.module.css";

export const DevToolsMenu: React.FC = () => (
  <details className={styles.menu} data-testid="dev-tools-menu">
    <summary className={styles.summary}>Dev Tools</summary>
    <Panel variant="raised" padding="none" className={styles.popover}>
      <GoldenPathSetup />
    </Panel>
  </details>
);
