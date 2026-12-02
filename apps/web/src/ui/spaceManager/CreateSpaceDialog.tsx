import React, { useState } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import { StorageSystemSchema } from "@storagemaxxing/catalog/StorageSystem";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { SpaceInstanceSchema } from "@storagemaxxing/assembly/SpaceInstance";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import { Field } from "../primitives/Field";
import { Input } from "../primitives/Input";
import { Select } from "../primitives/Select";
import { CreateSpaceInputSchema } from "./CreateSpaceForm";
import styles from "./CreateSpaceDialog.module.css";

export interface CreateSpaceDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export const CreateSpaceDialog: React.FC<CreateSpaceDialogProps> = ({
  isOpen,
  onClose,
}) => {
  const addTemplate = useStore((state) => state.addTemplate);
  const addSpace = useStore((state) => state.addSpace);
  const setActiveSpace = useStore((state) => state.setActiveSpace);

  const [name, setName] = useState("");
  const [system, setSystem] = useState("gridfinity");
  const [columns, setColumns] = useState("");
  const [rows, setRows] = useState("");
  const [depth, setDepth] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = CreateSpaceInputSchema.safeParse({
      name,
      system,
      columns,
      rows,
      depth,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    const template = createSpaceTemplate(
      crypto.randomUUID(),
      createDimensions3D(
        parsed.data.columns,
        parsed.data.rows,
        parsed.data.depth,
      ),
      "top",
    );
    const space = SpaceInstanceSchema.parse({
      id: crypto.randomUUID(),
      templateId: template.id,
      name: parsed.data.name,
      count: 1,
      constraints: {},
      system: parsed.data.system,
    });
    addTemplate(template);
    addSpace(space);
    setActiveSpace(space.id);

    setError(null);
    setName("");
    setColumns("");
    setRows("");
    setDepth("");
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title="Create space"
      size="md"
      data-testid="create-space-dialog"
    >
      <form
        data-testid="create-space-form"
        onSubmit={handleSubmit}
        className={styles.form}
      >
        <Field label="Space name" htmlFor="create-space-name">
          <Input
            id="create-space-name"
            type="text"
            placeholder="e.g. Workshop drawer"
            aria-label="Space name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid="create-space-name"
          />
        </Field>

        <Field label="Storage system" htmlFor="create-space-system">
          <Select
            id="create-space-system"
            value={system}
            aria-label="Storage system"
            onChange={(e) => setSystem(e.target.value)}
            data-testid="create-space-system"
          >
            {StorageSystemSchema.options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </Field>

        <div className={styles.dimensionsGrid}>
          <Field label="Columns" htmlFor="create-space-columns">
            <Input
              id="create-space-columns"
              type="text"
              placeholder="Columns"
              aria-label="Columns"
              value={columns}
              onChange={(e) => setColumns(e.target.value)}
              data-testid="create-space-columns"
            />
          </Field>
          <Field label="Rows" htmlFor="create-space-rows">
            <Input
              id="create-space-rows"
              type="text"
              placeholder="Rows"
              aria-label="Rows"
              value={rows}
              onChange={(e) => setRows(e.target.value)}
              data-testid="create-space-rows"
            />
          </Field>
          <Field label="Depth" htmlFor="create-space-depth">
            <Input
              id="create-space-depth"
              type="text"
              placeholder="Depth"
              aria-label="Depth"
              value={depth}
              onChange={(e) => setDepth(e.target.value)}
              data-testid="create-space-depth"
            />
          </Field>
        </div>

        {error && (
          <span
            data-testid="create-space-error"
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
            data-testid="create-space-submit"
          >
            Create space
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
