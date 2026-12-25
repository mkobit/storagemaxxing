import React, { useContext, useState } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { SpaceInstanceSchema } from "@storagemaxxing/assembly/SpaceInstance";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import { Field } from "../primitives/Field";
import { Input } from "../primitives/Input";
import { Select } from "../primitives/Select";
import {
  CreateSpaceInputSchema,
  SUPPORTED_STORAGE_SYSTEMS,
} from "./CreateSpaceForm";
import { buildStarterConstraints } from "../starterDrawer";
import {
  findSpacePreset,
  SPACE_PRESETS,
  type SpacePresetId,
} from "./spacePresets";
import { CompareRequestContext } from "./compareRequest";
import styles from "./CreateSpaceDialog.module.css";

export interface CreateSpaceDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export const CreateSpaceDialog: React.FC<CreateSpaceDialogProps> = ({
  isOpen,
  onClose,
}) => {
  const requestCompare = useContext(CompareRequestContext);
  const addTemplate = useStore((state) => state.addTemplate);
  const addSpace = useStore((state) => state.addSpace);
  const setActiveSpace = useStore((state) => state.setActiveSpace);

  const [presetId, setPresetId] = useState<SpacePresetId>("custom");
  const [name, setName] = useState("");
  const [system, setSystem] = useState("");
  const [width, setWidth] = useState("");
  const [depth, setDepth] = useState("");
  const [height, setHeight] = useState("");
  const [backClearance, setBackClearance] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSelectPreset = (nextPresetId: SpacePresetId) => {
    setPresetId(nextPresetId);
    const preset = findSpacePreset(nextPresetId);
    if (!preset) return;
    setName(preset.name);
    setSystem(preset.system);
    setWidth(preset.width);
    setDepth(preset.depth);
    setHeight(preset.height);
    setBackClearance(preset.backClearance);
    setError(null);
  };

  const closeAndShow = (chosenSystem: string | undefined) => {
    onClose();
    if (chosenSystem === undefined) {
      requestCompare?.();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = CreateSpaceInputSchema.safeParse({
      name,
      system,
      width,
      depth,
      height,
      backClearance,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    const activePreset = findSpacePreset(presetId);
    const constraints =
      activePreset?.hasStarterBins && parsed.data.system === activePreset.system
        ? buildStarterConstraints()
        : {};

    const template = createSpaceTemplate(
      crypto.randomUUID(),
      createDimensions3D(
        parsed.data.width,
        parsed.data.depth,
        parsed.data.height,
      ),
      "top",
      parsed.data.backClearance !== undefined
        ? { backClearance: parsed.data.backClearance }
        : undefined,
    );
    const space = SpaceInstanceSchema.parse({
      id: crypto.randomUUID(),
      templateId: template.id,
      name: parsed.data.name,
      count: 1,
      constraints,
      system: parsed.data.system,
    });
    addTemplate(template);
    addSpace(space);
    setActiveSpace(space.id);

    setError(null);
    setPresetId("custom");
    setSystem("");
    setName("");
    setWidth("");
    setDepth("");
    setHeight("");
    setBackClearance("");
    closeAndShow(parsed.data.system);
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
        <fieldset
          className={styles.presetFieldset}
          data-testid="create-space-presets"
        >
          <legend className={styles.presetLegend}>Quick start preset</legend>
          <div className={styles.presetGrid}>
            {SPACE_PRESETS.map((preset) => {
              const inputId = `create-space-preset-${preset.id}`;
              return (
                <div key={preset.id} className={styles.presetOption}>
                  <input
                    id={inputId}
                    type="radio"
                    name="create-space-preset"
                    value={preset.id}
                    checked={presetId === preset.id}
                    onChange={() => handleSelectPreset(preset.id)}
                    className={styles.presetRadio}
                    data-testid={inputId}
                  />
                  <label htmlFor={inputId} className={styles.presetLabel}>
                    <span className={styles.presetName}>{preset.label}</span>
                    <span className={styles.presetSummary}>
                      {preset.summary}
                    </span>
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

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
            <option value="">Compare all systems</option>
            {SUPPORTED_STORAGE_SYSTEMS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </Field>

        <div className={styles.dimensionsGrid}>
          <Field label="Width (in)" htmlFor="create-space-columns">
            <Input
              id="create-space-columns"
              type="text"
              placeholder="e.g. 15 3/4"
              aria-label="Width (in)"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
              data-testid="create-space-columns"
            />
          </Field>
          <Field label="Depth (in)" htmlFor="create-space-rows">
            <Input
              id="create-space-rows"
              type="text"
              placeholder="e.g. 18 1/2"
              aria-label="Depth (in)"
              value={depth}
              onChange={(e) => setDepth(e.target.value)}
              data-testid="create-space-rows"
            />
          </Field>
          <Field label="Height (in)" htmlFor="create-space-depth">
            <Input
              id="create-space-depth"
              type="text"
              placeholder="e.g. 4"
              aria-label="Height (in)"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              data-testid="create-space-depth"
            />
          </Field>
        </div>

        <Field
          label="Back clearance (in)"
          htmlFor="create-space-back-clearance"
        >
          <Input
            id="create-space-back-clearance"
            type="text"
            placeholder="Optional, e.g. 1 1/2"
            aria-label="Back clearance (in)"
            value={backClearance}
            onChange={(e) => setBackClearance(e.target.value)}
            data-testid="create-space-back-clearance"
          />
        </Field>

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
