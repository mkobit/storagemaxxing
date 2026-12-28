import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import type { Constraint, ConstraintRule } from "../src/Constraints";
import type { Event } from "../src/Event";
import {
  areaId,
  constraintId,
  eventId,
  groupId,
  partId,
  placementId,
  projectId,
  surfaceId,
  surfaceShapeId,
} from "../src/Ids";
import {
  DEFAULT_PLACEMENT_CONSTRAINTS,
  type Placement,
} from "../src/Placement";
import {
  createEmptyLayout,
  type Surface,
  type SurfaceShape,
} from "../src/Planning";
import { createEmptyProject, type Project } from "../src/Project";
import type { Scope } from "../src/Scope";

export const rect = (
  x: number,
  y: number,
  width: number,
  height: number,
): Rect =>
  createRect(
    micrometres(x),
    micrometres(y),
    micrometres(width),
    micrometres(height),
  );

export const box = (id: string): Placement => ({
  kind: "catalog",
  id: placementId(id),
  origin: "auto",
  partId: partId("bin-1x1"),
  position: { x: micrometres(0), y: micrometres(0) },
  rotation: 0,
  constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
});

export const shape: SurfaceShape = {
  id: surfaceShapeId("shape"),
  name: "Drawer",
  outline: rect(0, 0, 100, 100),
  usableHeight: micrometres(50),
};

export const drawer = (id: string, group = "chest"): Surface => ({
  id: surfaceId(id),
  groupId: groupId(group),
  name: id,
  kind: "drawer",
  shapeId: shape.id,
  areas: [{ id: areaId(`${id}-all`), name: "All", outline: shape.outline }],
  obstructions: [],
  layout: { ...createEmptyLayout(), placements: [box(`${id}-box`)] },
});

export const ungroupedDrawer = (id: string): Surface => {
  const { groupId: group, ...rest } = drawer(id);
  return rest;
};

export const rule = (
  id: string,
  scope: Scope,
  value: ConstraintRule,
  strength: Constraint["strength"] = "hard",
): Constraint => ({
  id: constraintId(id),
  scope,
  strength,
  rule: value,
});

export const home = (): Project => ({
  ...createEmptyProject(projectId("home"), "Home"),
  groups: [{ id: groupId("chest"), name: "Chest" }],
  surfaceShapes: [shape],
  surfaces: [drawer("a"), drawer("b"), drawer("c")],
});

export const renameEvent = (index: number): Event => ({
  id: eventId(`event-${index}`),
  parentId: index === 0 ? null : eventId(`event-${index - 1}`),
  command: "renameProject",
  timestamp: "2026-12-28T00:00:00.000Z",
  delta: {
    before: { name: `Name ${index}` },
    after: { name: `Name ${index + 1}` },
  },
  surfaceEffects: [],
  constraintEffects: [],
});

export const renameEvents = (count: number): readonly Event[] =>
  Array.from({ length: count }, (_, i) => renameEvent(i));
