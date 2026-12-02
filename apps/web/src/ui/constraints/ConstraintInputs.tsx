import React, { useId } from "react";
import { SpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import { Input } from "../primitives/Input";
import styles from "./ConstraintInputs.module.css";

type ConstraintInputsProps = {
  readonly constraint: SpaceConstraint;
  readonly onMinChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  readonly onMaxChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
};

export const ConstraintInputs: React.FC<ConstraintInputsProps> = ({
  constraint,
  onMinChange,
  onMaxChange,
}) => {
  const minId = useId();
  const maxId = useId();

  if (constraint.mode !== "soft" && constraint.mode !== "hard") {
    return null;
  }

  return (
    <div className={styles.container}>
      <label htmlFor={minId} className={styles.label}>
        Min:
        <Input
          id={minId}
          type="number"
          size="sm"
          min={constraint.mode === "hard" ? 1 : 0}
          value={constraint.lo}
          onChange={onMinChange}
          data-testid="min-input"
          className={styles.input}
        />
      </label>
      <label htmlFor={maxId} className={styles.label}>
        Max:
        <Input
          id={maxId}
          type="number"
          size="sm"
          min={constraint.lo}
          value={constraint.hi ?? ""}
          onChange={onMaxChange}
          placeholder="none"
          data-testid="max-input"
          className={styles.input}
        />
      </label>
    </div>
  );
};
