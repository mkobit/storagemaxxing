import { useState } from "react";
import type React from "react";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import type { PartId, SpaceId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { addBin, moveBin, removeBin } from "./binCommands";
import {
  snapBox,
  type Box,
  type Scene,
  type SceneBin,
  type Size,
} from "./plannerScene";
import { planStore } from "./plannerStore";

/** A bin of the drawer, or one more bin from the inventory. */
export type DragSource =
  | { readonly kind: "placed"; readonly bin: SceneBin }
  | { readonly kind: "new"; readonly partId: PartId };

export type Drag = {
  readonly source: DragSource;
  readonly size: Size;
  /** From the back left corner of the bin to the pointer, from 0 to 1. */
  readonly hold: { readonly x: number; readonly y: number };
  readonly from: { readonly x: number; readonly y: number };
  readonly pointer: { readonly x: number; readonly y: number };
  readonly pointerId: number;
  /** False until the pointer moves more than a tap does. */
  readonly isMoving: boolean;
  /** What a drop here does. `null`: nothing. */
  readonly command: PlanCommand | null;
  /** The project after a drop here. `null`: as it is now. */
  readonly preview: Project | null;
};

/** The drawing of the drawer on the screen. */
export type DrawingPlace = {
  readonly left: number;
  readonly top: number;
  /** Pixels for each micrometre. */
  readonly scale: number;
};

type DragOptions = {
  readonly scene: Scene;
  readonly spaceId: SpaceId;
  readonly placeOfDrawing: () => DrawingPlace;
  readonly onDrop: (command: PlanCommand) => void;
  /** The user drags a pinned bin. */
  readonly onPinned: () => void;
};

const TAP_DISTANCE = 5;
const SNAP_DISTANCE = 14;

const isInDrawer = ({ width, depth }: Scene, box: Box): boolean => {
  const x = box.x + box.width / 2;
  const y = box.y + box.depth / 2;
  return x >= 0 && x <= width && y >= 0 && y <= depth;
};

const dropCommand = (
  { scene, spaceId }: DragOptions,
  source: DragSource,
  { box, reach }: { readonly box: Box; readonly reach: number },
): PlanCommand | null => {
  if (!isInDrawer(scene, box)) {
    return source.kind === "placed" ? removeBin(source.bin) : null;
  }
  return source.kind === "placed"
    ? moveBin(source.bin, snapBox(scene, box, { reach, ignore: source.bin.id }))
    : addBin(spaceId, source.partId, snapBox(scene, box, { reach }));
};

/**
 * Drag a bin with a mouse, a finger, or a pen. The container gets the pointer
 * events, because React can draw the bin again during the drag.
 */
export const useBinDrag = (options: DragOptions) => {
  const [drag, setDrag] = useState<Drag | null>(null);

  const start = (
    event: React.PointerEvent<Element>,
    source: DragSource,
    size: Size,
  ): void => {
    if (event.button !== 0 || drag !== null) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const pointer = { x: event.clientX, y: event.clientY };
    setDrag({
      source,
      size,
      hold:
        source.kind === "new"
          ? { x: 0.5, y: 0.5 }
          : {
              x: (pointer.x - rect.left) / rect.width,
              y: (pointer.y - rect.top) / rect.height,
            },
      from: pointer,
      pointer,
      pointerId: event.pointerId,
      isMoving: false,
      command: null,
      preview: null,
    });
  };

  const moveTo = (active: Drag, x: number, y: number): Drag => {
    const { left, top, scale } = options.placeOfDrawing();
    const { size, hold, source } = active;
    const back = options.scene.depth - (y - top) / scale + hold.y * size.depth;
    const box = {
      ...size,
      x: (x - left) / scale - hold.x * size.width,
      y: back - size.depth,
    };
    const command = dropCommand(options, source, {
      box,
      reach: SNAP_DISTANCE / scale,
    });
    return {
      ...active,
      pointer: { x, y },
      isMoving: true,
      command,
      preview: command && planStore.actions.previewCommand(command),
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>): void => {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!drag.isMoving) {
      if (Math.hypot(x - drag.from.x, y - drag.from.y) < TAP_DISTANCE) return;
      if (drag.source.kind === "placed" && drag.source.bin.isPinned) {
        setDrag(null);
        options.onPinned();
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDrag(moveTo(drag, x, y));
  };

  const onPointerUp = (event: React.PointerEvent<HTMLElement>): void => {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    setDrag(null);
    if (drag.isMoving && drag.command !== null) options.onDrop(drag.command);
  };

  return {
    /** Only while the bin moves. A tap is not a drag. */
    drag: drag?.isMoving === true ? drag : null,
    start,
    cancel: () => setDrag(null),
    handlers: {
      onPointerMove,
      onPointerUp,
      onPointerCancel: () => setDrag(null),
    },
  };
};
