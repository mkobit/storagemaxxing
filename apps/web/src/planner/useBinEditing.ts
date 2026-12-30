import { useState } from "react";
import type React from "react";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import type { PlacedPartId, SpaceId } from "@storagemaxxing/domain/Ids";
import { addBin, moveBin, removeBin } from "./binCommands";
import type { InventoryBin } from "./InventoryList";
import {
  addedBin,
  clamp,
  nearestFreePlace,
  overlappedBy,
  plannerScene,
  type Scene,
  type SceneBin,
} from "./plannerScene";
import { planStore } from "./plannerStore";

type Direction = readonly [number, number];

/** One press of an arrow key: half an inch. */
const KEY_STEP = 12_700;
const ARROWS: ReadonlyMap<string, Direction> = new Map([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, 1]],
  ["ArrowDown", [0, -1]],
]);
const PINNED = "This bin is pinned. Unpin it to move it";

const newBinIn = (before: Scene, spaceId: SpaceId): PlacedPartId | null => {
  const project = planStore.state.getState().open?.plan.project;
  const after = project ? plannerScene(project, spaceId) : null;
  return after === null ? null : (addedBin(before, after)?.id ?? null);
};

/** What the user does with the bins of one drawer, and the selected bin. */
export const useBinEditing = (scene: Scene, spaceId: SpaceId) => {
  const [selectedId, setSelectedId] = useState<PlacedPartId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Do a command. A new bin becomes the selected one. */
  const change = (command: PlanCommand): void => {
    const { kind } = planStore.actions.runCommand(command);
    setNotice(kind === "refused" ? "This change is not possible" : null);
    if (command.kind === "movePart") setSelectedId(command.placedPartId);
    if (command.kind === "addPart") setSelectedId(newBinIn(scene, spaceId));
  };

  /** One more tap on an overlap selects the bin below. */
  const select = (bin: SceneBin | null): void => {
    const next =
      bin !== null && bin.id === selectedId ? overlappedBy(scene, bin.id) : bin;
    setNotice(null);
    setSelectedId(next?.id ?? null);
  };

  const add = (item: InventoryBin): void => {
    const place = nearestFreePlace(scene, item.size, { near: { x: 0, y: 0 } });
    if (place === null) {
      setNotice(`No free place for ${item.name}. Drag it where you want it`);
      return;
    }
    change(addBin(spaceId, item.partId, place));
  };

  const step = (bin: SceneBin, [x, y]: Direction): void => {
    if (bin.isPinned) {
      setNotice(PINNED);
      return;
    }
    change(
      moveBin(bin, {
        x: clamp(bin.x + x * KEY_STEP, 0, scene.width - bin.width),
        y: clamp(bin.y + y * KEY_STEP, 0, scene.depth - bin.depth),
      }),
    );
  };

  const onBinKeyDown = (event: React.KeyboardEvent, bin: SceneBin): void => {
    const arrow = ARROWS.get(event.key);
    if (arrow !== undefined) {
      event.preventDefault();
      step(bin, arrow);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(bin);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      change(removeBin(bin));
    }
  };

  return {
    /** Undefined also when an undo took the bin away. */
    selected: scene.bins.find((bin) => bin.id === selectedId),
    notice,
    change,
    select,
    add,
    onBinKeyDown,
    sayPinned: () => setNotice(PINNED),
  };
};
