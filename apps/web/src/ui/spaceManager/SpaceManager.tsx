import React, { useState } from "react";
import type { SpaceInstance } from "@storagemaxxing/assembly/SpaceInstance";
import type { SpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { useStore } from "@storagemaxxing/store/useStore";
import { Button } from "../primitives/Button";
import { CreateSpaceFormPanel } from "./CreateSpaceFormPanel";
import { DeleteSpaceDialog } from "./DeleteSpaceDialog";
import { EditSpaceDialog } from "./EditSpaceDialog";
import { SpaceSwitcher } from "./SpaceSwitcher";
import styles from "./SpaceManager.module.css";

interface ActiveSpaceControlsProps {
  readonly space: SpaceInstance;
  readonly template: SpaceTemplate | undefined;
}

const ActiveSpaceControls: React.FC<ActiveSpaceControlsProps> = ({
  space,
  template,
}) => {
  const updateSpace = useStore((state) => state.updateSpace);
  const [countDraftState, setCountDraftState] = useState<{
    readonly spaceId: string;
    readonly value: string;
  } | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const countDraft =
    countDraftState?.spaceId === space.id
      ? countDraftState.value
      : String(space.count);

  const handleCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCountDraftState({ spaceId: space.id, value: raw });
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed >= 1) {
      updateSpace(space.id, { count: parsed });
    }
  };

  const handleStepCount = (delta: number) => {
    setCountDraftState(null);
    updateSpace(space.id, { count: space.count + delta });
  };

  return (
    <>
      <div role="group" aria-label="Drawer count" className={styles.countGroup}>
        <Button
          size="sm"
          variant="secondary"
          data-testid="space-count-decrement"
          aria-label="Decrease drawer count"
          disabled={space.count <= 1}
          onClick={() => handleStepCount(-1)}
        >
          -
        </Button>
        <input
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          aria-label="Drawer count"
          data-testid="space-count-input"
          className={styles.countInput}
          value={countDraft}
          onChange={handleCountChange}
          onBlur={() => setCountDraftState(null)}
        />
        <Button
          size="sm"
          variant="secondary"
          data-testid="space-count-increment"
          aria-label="Increase drawer count"
          onClick={() => handleStepCount(1)}
        >
          +
        </Button>
      </div>
      <Button
        size="sm"
        variant="secondary"
        data-testid="edit-space-open"
        aria-label={`Edit ${space.name}`}
        onClick={() => setIsEditOpen(true)}
      >
        Edit
      </Button>
      <Button
        size="sm"
        variant="danger"
        data-testid="delete-space-open"
        aria-label={`Delete ${space.name}`}
        onClick={() => setIsDeleteOpen(true)}
      >
        Delete
      </Button>
      {isEditOpen && (
        <EditSpaceDialog
          key={space.id}
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          space={space}
          template={template}
        />
      )}
      <DeleteSpaceDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        space={space}
      />
    </>
  );
};

export const SpaceManager: React.FC = () => {
  const spaces = useStore((state) => state.spaces);
  const activeSpaceId = useStore((state) => state.activeSpaceId);
  const templatesById = useStore((state) => state.templatesById);

  const activeSpace =
    spaces.find((s) => s.id === activeSpaceId) ?? spaces[0] ?? null;

  return (
    <div data-testid="space-manager" className={styles.container}>
      <CreateSpaceFormPanel />
      <SpaceSwitcher />
      {activeSpace && (
        <ActiveSpaceControls
          space={activeSpace}
          template={templatesById[activeSpace.templateId]}
        />
      )}
    </div>
  );
};
