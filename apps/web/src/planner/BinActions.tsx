import { useState } from "react";
import type React from "react";
import { Button } from "../ui/primitives/Button";
import type { SceneBin } from "./plannerScene";
import styles from "./Planner.module.css";

type BinActionsProps = {
  readonly bin: SceneBin;
  /** What a press on "Move aside" does with the bin that overlaps this one. */
  readonly other: {
    readonly name: string;
    readonly hasPlace: boolean;
  } | null;
  readonly onAside: () => void;
  readonly onTurn: () => void;
  readonly onPin: () => void;
  readonly onRename: (label: string) => void;
  readonly onRemove: () => void;
};

const NameForm: React.FC<{
  readonly bin: SceneBin;
  readonly onDone: (label: string | null) => void;
}> = ({ bin, onDone }) => (
  <form
    className={styles.actions}
    onSubmit={(event) => {
      event.preventDefault();
      const label = new FormData(event.currentTarget).get("label");
      onDone(typeof label === "string" ? label.trim() : null);
    }}
  >
    <label className={styles.nameField}>
      Name
      <input
        name="label"
        defaultValue={bin.label}
        maxLength={30}
        autoComplete="off"
        onKeyDown={(event) => {
          if (event.key === "Escape") onDone(null);
        }}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the user pressed "Name" to type here
        autoFocus
      />
    </label>
    <Button type="submit" variant="primary">
      Done
    </Button>
  </form>
);

export const BinActions: React.FC<BinActionsProps> = ({
  bin,
  other,
  onAside,
  onTurn,
  onPin,
  onRename,
  onRemove,
}) => {
  const [isNaming, setIsNaming] = useState(false);
  if (isNaming) {
    return (
      <NameForm
        bin={bin}
        onDone={(label) => {
          setIsNaming(false);
          if (label !== null) onRename(label);
        }}
      />
    );
  }
  return (
    <div className={styles.actions} role="group" aria-label={bin.name}>
      {other && (
        <Button variant="primary" onClick={onAside}>
          {other.hasPlace
            ? `Move ${other.name} aside`
            : `Take ${other.name} out`}
        </Button>
      )}
      {!bin.isPinned && bin.width !== bin.depth && (
        <Button onClick={onTurn}>Turn</Button>
      )}
      <Button onClick={onPin}>{bin.isPinned ? "Unpin" : "Pin"}</Button>
      <Button onClick={() => setIsNaming(true)}>Name</Button>
      <Button onClick={onRemove}>Remove</Button>
    </div>
  );
};
