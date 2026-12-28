import type { Event } from "@storagemaxxing/domain/Event";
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
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACEMENT_CONSTRAINTS,
  type Placement,
} from "@storagemaxxing/domain/Placement";
import {
  createEmptyLayout,
  type Surface,
} from "@storagemaxxing/domain/Planning";
import {
  createEmptyProject,
  type Project,
} from "@storagemaxxing/domain/Project";
import { projectScope } from "@storagemaxxing/domain/Scope";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";

const outline = createRect(
  micrometres(0),
  micrometres(0),
  micrometres(609_600),
  micrometres(400_050),
);

const placement = (surface: number, index: number): Placement => ({
  kind: "catalog",
  id: placementId(`placement-${surface}-${index}`),
  partId: partId(`schaller-${(index % 4) + 1}x2`),
  position: {
    x: micrometres((index % 6) * 101_600),
    y: micrometres(Math.floor(index / 6) * 80_010),
  },
  rotation: index % 2 === 0 ? 0 : 90,
  constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
});

const drawer = (surface: number, placementCount: number): Surface => ({
  id: surfaceId(`drawer-${surface}`),
  groupId: groupId("chest"),
  name: `Drawer ${surface}`,
  kind: "drawer",
  shapeId: surfaceShapeId("storklinta"),
  areas: [{ id: areaId(`area-${surface}`), name: "All", outline }],
  obstructions: [],
  layout: {
    ...createEmptyLayout(),
    placements: Array.from({ length: placementCount }, (_, i) =>
      placement(surface, i),
    ),
  },
});

export const chestProject = (
  id = "home",
  name = "Home",
  placementsPerDrawer = 30,
): Project => ({
  ...createEmptyProject(projectId(id), name, "in"),
  groups: [
    {
      id: groupId("chest"),
      name: "STORKLINTA chest",
      surfaceIds: [1, 2, 3].map((n) => surfaceId(`drawer-${n}`)),
    },
  ],
  surfaceShapes: [
    {
      id: surfaceShapeId("storklinta"),
      name: "STORKLINTA drawer",
      outline,
      usableHeight: micrometres(152_400),
    },
  ],
  surfaces: [1, 2, 3].map((n) => drawer(n, placementsPerDrawer)),
  constraints: [
    {
      id: constraintId("keep-bins"),
      scope: projectScope(projectId(id)),
      strength: "hard",
      rule: {
        kind: "keepAtLeast",
        partId: partId("schaller-1x2"),
        count: 2,
      },
    },
  ],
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
