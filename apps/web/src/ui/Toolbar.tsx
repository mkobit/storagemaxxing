import React from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import { Button } from "./primitives/Button";
import styles from "./Toolbar.module.css";

export type ToolbarProps = {
  readonly onZoomIn?: () => void;
  readonly onZoomOut?: () => void;
  readonly onFit?: () => void;
  readonly wireframeEnabled?: boolean;
  readonly onToggleWireframe?: () => void;
  readonly onSolve?: () => void;
  readonly solveDisabled?: boolean;
  readonly isSolving?: boolean;
  readonly shortcutsOpen?: boolean;
  readonly onToggleShortcuts?: () => void;
};

export const Toolbar: React.FC<ToolbarProps> = ({
  onZoomIn,
  onZoomOut,
  onFit,
  wireframeEnabled = false,
  onToggleWireframe,
  onSolve,
  solveDisabled = false,
  isSolving = false,
  shortcutsOpen = false,
  onToggleShortcuts,
}) => {
  const mode = useStore((state) => state.mode);
  const setMode = useStore((state) => state.setMode);

  return (
    <div className={styles.toolbar} data-testid="toolbar">
      <div className={styles.group}>
        <Button
          size="sm"
          active={mode === "select"}
          onClick={() => setMode("select")}
          data-testid="mode-select"
        >
          Select
        </Button>
        <Button
          size="sm"
          active={mode === "pan"}
          onClick={() => setMode("pan")}
          data-testid="mode-pan"
        >
          Pan
        </Button>
      </div>

      <div className={styles.divider} />

      <div className={styles.group}>
        <Button
          size="sm"
          onClick={onZoomIn}
          data-testid="viewport-zoom-in"
          aria-label="Zoom in"
          title="Zoom in"
        >
          Zoom in
        </Button>
        <Button
          size="sm"
          onClick={onZoomOut}
          data-testid="viewport-zoom-out"
          aria-label="Zoom out"
          title="Zoom out"
        >
          Zoom out
        </Button>
        <Button
          size="sm"
          onClick={onFit}
          data-testid="viewport-fit"
          aria-label="Fit view"
          title="Fit view"
        >
          Fit
        </Button>
      </div>

      <div className={styles.divider} />

      <Button
        size="sm"
        data-testid="wireframe-toggle"
        active={wireframeEnabled}
        onClick={onToggleWireframe}
      >
        Wireframe preview
      </Button>

      {onSolve && (
        <>
          <div className={styles.divider} />
          <Button
            size="sm"
            data-testid="solve-layout-button"
            disabled={solveDisabled}
            onClick={onSolve}
          >
            {isSolving ? "Solving…" : "Optimize"}
          </Button>
        </>
      )}

      <div className={styles.divider} />

      <Button
        size="sm"
        data-testid="shortcuts-help-trigger"
        aria-label="Keyboard shortcuts"
        aria-haspopup="dialog"
        aria-expanded={shortcutsOpen}
        title="Keyboard shortcuts (?)"
        onClick={onToggleShortcuts}
      >
        ?
      </Button>
    </div>
  );
};
