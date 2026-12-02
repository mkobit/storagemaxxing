import React from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import type { SpaceInstance } from "@storagemaxxing/assembly/SpaceInstance";
import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import styles from "./CreateSpaceDialog.module.css";

export interface DeleteSpaceDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly space: SpaceInstance;
}

export const DeleteSpaceDialog: React.FC<DeleteSpaceDialogProps> = ({
  isOpen,
  onClose,
  space,
}) => {
  const removeSpace = useStore((state) => state.removeSpace);

  if (!isOpen) return null;

  const handleConfirm = () => {
    removeSpace(space.id);
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title="Delete space"
      size="sm"
      data-testid="delete-space-dialog"
    >
      <div className={styles.form}>
        <p data-testid="delete-space-message">
          Delete &ldquo;{space.name}&rdquo;? This removes the space and its
          layout.
        </p>
        <div className={styles.actions}>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            data-testid="delete-space-cancel"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirm}
            data-testid="delete-space-confirm"
          >
            Delete
          </Button>
        </div>
      </div>
    </Dialog>
  );
};
