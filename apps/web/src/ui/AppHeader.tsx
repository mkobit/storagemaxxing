import React, { useRef, useState } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import type { AppState } from "@storagemaxxing/store/StoreTypes";
import {
  serializeSketch,
  parseSketch,
  type Sketch,
} from "@storagemaxxing/store/SketchSerialization";
import { DevToolsMenu } from "./DevToolsMenu";
import { FeedbackMenu } from "./FeedbackMenu";
import { SpaceManager } from "./spaceManager/SpaceManager";
import { ThemeToggle } from "./theme/ThemeToggle";
import { Button } from "./primitives/Button";
import { Dialog } from "./primitives/Dialog";
import styles from "./AppHeader.module.css";

const SKETCH_FILE_NAME = "storagemaxxing-sketch.json";

const hasExistingProject = (
  state: Pick<AppState, "spaces" | "templatesById" | "constraintsBySpace">,
): boolean =>
  state.spaces.length > 0 ||
  Object.keys(state.templatesById).length > 0 ||
  Object.keys(state.constraintsBySpace).length > 0;

export const AppHeader: React.FC = () => {
  const loadSketch = useStore((state) => state.loadSketch);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingSketch, setPendingSketch] = useState<Sketch | null>(null);

  const handleExport = () => {
    const json = serializeSketch(useStore.getState());
    const url = URL.createObjectURL(
      new Blob([json], { type: "application/json" }),
    );
    const link = document.createElement("a");
    // eslint-disable-next-line functional/immutable-data -- HTMLAnchorElement is a native mutable browser object; there is no immutable alternative to setting href to trigger a file download
    link.href = url;
    // eslint-disable-next-line functional/immutable-data -- same as href above, setting download is the only way to name the downloaded file
    link.download = SKETCH_FILE_NAME;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = e.target.files?.[0];
    // eslint-disable-next-line functional/immutable-data -- resetting the native file input's value is the only way to let the same file be re-selected/re-imported later
    e.target.value = "";
    if (!file) return;
    try {
      const parsedSketch = parseSketch(await file.text());
      setImportError(null);
      if (hasExistingProject(useStore.getState())) {
        setPendingSketch(parsedSketch);
        return;
      }
      loadSketch(parsedSketch);
    } catch {
      setImportError("Invalid sketch file");
    }
  };

  const handleCancelImport = () => {
    setPendingSketch(null);
  };

  const handleConfirmImport = () => {
    if (!pendingSketch) return;
    loadSketch(pendingSketch);
    setPendingSketch(null);
  };

  return (
    <header className={styles.header} data-testid="app-header">
      <div className={styles.brandGroup}>
        <h1 className={styles.title}>Storagemaxxing</h1>
        <div className={styles.divider} />
        <SpaceManager />
      </div>
      <div className={styles.actions}>
        <Button size="sm" onClick={handleExport} data-testid="export-sketch">
          Export
        </Button>
        <Button
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          data-testid="import-sketch"
        >
          Import
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleImportFile}
          data-testid="import-sketch-input"
          aria-hidden="true"
          className={styles.fileInput}
        />
        {importError && (
          <span className={styles.importError}>{importError}</span>
        )}
        <div className={`${styles.divider} ${styles.actionsDivider}`} />
        <DevToolsMenu />
        <div className={`${styles.divider} ${styles.actionsDivider}`} />
        <FeedbackMenu />
        <div className={`${styles.divider} ${styles.actionsDivider}`} />
        <ThemeToggle />
      </div>
      {pendingSketch && (
        <Dialog
          open
          onClose={handleCancelImport}
          title="Replace current project?"
          size="sm"
          data-testid="import-confirm-dialog"
        >
          <p className={styles.confirmMessage}>
            Importing this sketch will replace your current spaces, templates,
            and constraints. This cannot be undone.
          </p>
          <div className={styles.confirmActions}>
            <Button
              type="button"
              variant="secondary"
              onClick={handleCancelImport}
              data-testid="cancel-import-sketch"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmImport}
              data-testid="confirm-import-sketch"
            >
              Replace project
            </Button>
          </div>
        </Dialog>
      )}
    </header>
  );
};
