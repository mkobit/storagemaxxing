import type React from "react";
import type { Scene, SceneBin } from "./plannerScene";
import type { Drag } from "./useBinDrag";
import styles from "./Planner.module.css";

const noteOf = (
  { source, command }: Drag,
  shown: Scene,
  dragged: SceneBin | undefined,
): string => {
  if (command?.kind === "removePart") return "Take out";
  if (source.kind === "new" && command === null) return "";
  const isWrong = shown.problems.some(
    ({ binIds }) => dragged !== undefined && binIds.includes(dragged.id),
  );
  return isWrong ? "Overlaps" : "";
};

type DragGhostProps = {
  /** `null`: the user drags nothing. */
  readonly drag: Drag | null;
  /** The drawer as it is after a drop here. */
  readonly shown: Scene;
  readonly dragged: SceneBin | undefined;
  /** Pixels for each micrometre. */
  readonly scale: number;
  readonly toneOf: (bin: Pick<SceneBin, "partId">) => number;
};

/** The bin below the pointer, with a word about what a drop does. */
export const DragGhost: React.FC<DragGhostProps> = ({
  drag,
  shown,
  dragged,
  scale,
  toneOf,
}) => {
  if (drag === null) return null;
  const width = drag.size.width * scale;
  const height = drag.size.depth * scale;
  const { x, y } = drag.pointer;
  const { source } = drag;
  const note = noteOf(drag, shown, dragged);
  return (
    <div
      className={styles.ghost}
      data-tone={toneOf(source.kind === "placed" ? source.bin : source)}
      data-wrong={note === "Overlaps"}
      aria-hidden="true"
      style={{
        width,
        height,
        transform: `translate(${x - drag.hold.x * width}px, ${y - drag.hold.y * height}px)`,
      }}
    >
      {note !== "" && <span>{note}</span>}
    </div>
  );
};
