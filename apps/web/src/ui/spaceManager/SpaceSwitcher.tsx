import React, { useEffect, useRef, useState } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import { Button } from "../primitives/Button";
import { Panel } from "../primitives/Panel";
import styles from "./SpaceSwitcher.module.css";

export interface SpaceSwitcherProps {
  readonly defaultOpen?: boolean;
}

export const SpaceSwitcher: React.FC<SpaceSwitcherProps> = ({
  defaultOpen = false,
}) => {
  const spaces = useStore((state) => state.spaces);
  const activeSpaceId = useStore((state) => state.activeSpaceId);
  const setActiveSpace = useStore((state) => state.setActiveSpace);
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handleMouseDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handleMouseDown);
    };
  }, [isOpen]);

  if (spaces.length === 0) {
    return (
      <div data-testid="space-switcher" className={styles.emptyState}>
        No spaces yet
      </div>
    );
  }

  const activeSpace = spaces.find((s) => s.id === activeSpaceId) ?? spaces[0];

  return (
    <div
      ref={containerRef}
      data-testid="space-switcher"
      className={styles.container}
    >
      <Button
        size="sm"
        data-testid="space-switcher-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={styles.trigger}
      >
        <span className={styles.triggerLabel}>{activeSpace?.name}</span>
        <span aria-hidden="true" className={styles.chevron}>
          ▾
        </span>
      </Button>

      {isOpen && (
        <Panel
          variant="raised"
          padding="none"
          role="group"
          aria-label="Spaces"
          data-testid="space-switcher-menu"
          className={styles.menu}
        >
          {spaces.map((space) => {
            const isActive = space.id === activeSpaceId;
            return (
              <button
                key={space.id}
                type="button"
                aria-current={isActive}
                data-testid={`space-item-${space.id}`}
                onClick={() => {
                  setActiveSpace(space.id);
                  setIsOpen(false);
                }}
                className={
                  isActive ? `${styles.item} ${styles.itemActive}` : styles.item
                }
              >
                <span className={styles.itemName}>{space.name}</span>
                {space.count > 1 && (
                  <span
                    className={styles.itemCount}
                    aria-label={`${space.count} drawers`}
                  >
                    ×{space.count}
                  </span>
                )}
                {isActive && (
                  <span aria-hidden="true" className={styles.checkmark}>
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </Panel>
      )}
    </div>
  );
};
