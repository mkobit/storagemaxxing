import { useMemo } from "react";
import type React from "react";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { DragGhost } from "./DragGhost";
import {
  DrawerDrawing,
  drawingLayout,
  type DrawingLayout,
} from "./DrawerDrawing";
import { InventoryList } from "./InventoryList";
import { inventoryOf, toneIn } from "./inventoryOf";
import {
  addedBin,
  plannerScene,
  statusText,
  type Scene,
  type SceneBin,
} from "./plannerScene";
import { SelectedBin } from "./SelectedBin";
import { useBinDrag, type Drag, type DrawingPlace } from "./useBinDrag";
import { useBinEditing } from "./useBinEditing";
import { useElementSize } from "./useElementSize";
import styles from "./Planner.module.css";

type WorkspaceProps = {
  readonly project: Project;
  readonly spaceId: SpaceId;
  readonly scene: Scene;
};

const placeOnScreen = (
  element: HTMLElement | null,
  layout: DrawingLayout | null,
): DrawingPlace => {
  if (element === null || layout === null) return { left: 0, top: 0, scale: 1 };
  const { left, top } = element.getBoundingClientRect();
  return {
    left: left + layout.left,
    top: top + layout.top,
    scale: layout.scale,
  };
};

/** The drawer as it is after a drop now, and the bin that moves. */
const duringDrag = (
  drag: Drag | null,
  scene: Scene,
  spaceId: SpaceId,
): { readonly shown: Scene; readonly dragged?: SceneBin } => {
  if (drag === null) return { shown: scene };
  const { preview, source } = drag;
  const shown = (preview && plannerScene(preview, spaceId)) ?? scene;
  return {
    shown,
    dragged:
      source.kind === "placed"
        ? shown.bins.find((bin) => bin.id === source.bin.id)
        : addedBin(scene, shown),
  };
};

const Status: React.FC<{
  readonly scene: Scene;
  readonly notice: string | null;
}> = ({ scene, notice }) => (
  <p
    className={styles.status}
    data-problem={(scene.problems.length > 0 && notice === null) || undefined}
    aria-live="polite"
  >
    {notice ?? statusText(scene)}
  </p>
);

export const Workspace: React.FC<WorkspaceProps> = ({
  project,
  spaceId,
  scene,
}) => {
  const { ref, element, size } = useElementSize();
  const layout = size && drawingLayout(size, scene);
  const inventory = useMemo(() => inventoryOf(project), [project]);
  const toneOf = toneIn(inventory);
  const editing = useBinEditing(scene, spaceId);
  const { selected } = editing;
  const { drag, start, cancel, handlers } = useBinDrag({
    scene,
    spaceId,
    placeOfDrawing: () => placeOnScreen(element, layout),
    onDrop: editing.change,
    onPinned: editing.sayPinned,
  });
  const { shown, dragged } = duringDrag(drag, scene, spaceId);

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    cancel();
    editing.select(null);
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the bins in it are the controls; it only follows their drag
    <main
      className={styles.workspace}
      data-dragging={drag !== null}
      onKeyDown={onKeyDown}
      {...handlers}
    >
      <section className={styles.stage}>
        <div ref={ref} className={styles.picture}>
          {layout && (
            <DrawerDrawing
              scene={shown}
              layout={layout}
              unit={project.displayUnit}
              selectedId={selected?.id}
              draggedId={dragged?.id}
              toneOf={toneOf}
              onPress={(event, bin) =>
                start(event, { kind: "placed", bin }, bin)
              }
              onSelect={editing.select}
              onKeyDown={editing.onBinKeyDown}
            />
          )}
        </div>
        <Status scene={shown} notice={editing.notice} />
        <div className={styles.actionRow}>
          <SelectedBin
            key={selected?.id}
            scene={scene}
            bin={selected}
            onChange={editing.change}
          />
        </div>
      </section>
      <InventoryList
        items={inventory}
        onPress={(event, { partId, size: binSize }) =>
          start(event, { kind: "new", partId }, binSize)
        }
        onAdd={editing.add}
      />
      {layout && (
        <DragGhost
          drag={drag}
          shown={shown}
          dragged={dragged}
          scale={layout.scale}
          toneOf={toneOf}
        />
      )}
    </main>
  );
};
