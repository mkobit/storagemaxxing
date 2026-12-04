import React, { useState } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import type { SpaceInstance } from "@storagemaxxing/assembly/SpaceInstance";
import type { SpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import { Field } from "../primitives/Field";
import { Input } from "../primitives/Input";
import { EditSpaceInputSchema } from "./CreateSpaceForm";
import styles from "./CreateSpaceDialog.module.css";

export interface EditSpaceDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly space: SpaceInstance;
  readonly template: SpaceTemplate | undefined;
}

const formatBackClearance = (template: SpaceTemplate | undefined): string =>
  template?.backClearance !== undefined ? String(template.backClearance) : "";

export const EditSpaceDialog: React.FC<EditSpaceDialogProps> = ({
  isOpen,
  onClose,
  space,
  template,
}) => {
  const updateSpace = useStore((state) => state.updateSpace);
  const setSpaceBackClearance = useStore(
    (state) => state.setSpaceBackClearance,
  );

  const [name, setName] = useState(space.name);
  const [count, setCount] = useState(String(space.count));
  const [backClearance, setBackClearance] = useState(() =>
    formatBackClearance(template),
  );
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = EditSpaceInputSchema.safeParse({
      name,
      count,
      backClearance,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    updateSpace(space.id, {
      name: parsed.data.name,
      count: parsed.data.count,
    });
    setSpaceBackClearance(space.templateId, parsed.data.backClearance);
    setError(null);
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title="Edit space"
      size="sm"
      data-testid="edit-space-dialog"
    >
      <form
        data-testid="edit-space-form"
        onSubmit={handleSubmit}
        className={styles.form}
      >
        <Field label="Space name" htmlFor="edit-space-name">
          <Input
            id="edit-space-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid="edit-space-name"
          />
        </Field>

        <Field label="Drawer count" htmlFor="edit-space-count">
          <Input
            id="edit-space-count"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={count}
            onChange={(e) => setCount(e.target.value)}
            data-testid="edit-space-count"
          />
        </Field>

        <Field label="Back clearance (in)" htmlFor="edit-space-back-clearance">
          <Input
            id="edit-space-back-clearance"
            type="text"
            placeholder="Optional, e.g. 1 1/2"
            value={backClearance}
            onChange={(e) => setBackClearance(e.target.value)}
            data-testid="edit-space-back-clearance"
          />
        </Field>

        {error && (
          <span
            data-testid="edit-space-error"
            role="alert"
            className={styles.error}
          >
            {error}
          </span>
        )}

        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            data-testid="edit-space-submit"
          >
            Save changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
