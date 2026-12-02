import React from "react";
import { CreateSpaceFormPanel } from "./CreateSpaceFormPanel";
import { SpaceSwitcher } from "./SpaceSwitcher";
import styles from "./SpaceManager.module.css";

export const SpaceManager: React.FC = () => (
  <div data-testid="space-manager" className={styles.container}>
    <CreateSpaceFormPanel />
    <SpaceSwitcher />
  </div>
);
