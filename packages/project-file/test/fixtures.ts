import type { Event } from "@storagemaxxing/domain/Event";
import {
  ruleId,
  eventId,
  gridId,
  groupId,
  layoutGridId,
  partId,
  placedPartId,
  projectId,
  spaceId,
  spaceTypeId,
  zoneId,
} from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import { createEmptyLayout, type Space } from "@storagemaxxing/domain/Planning";
import {
  createEmptyProject,
  type Project,
} from "@storagemaxxing/domain/Project";
import { projectScope, zoneScope } from "@storagemaxxing/domain/Scope";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";

const outline = createRect(
  micrometres(0),
  micrometres(0),
  micrometres(609_600),
  micrometres(400_050),
);

const placedPart = (space: number, index: number): PlacedPart => ({
  kind: "catalog",
  id: placedPartId(`placedPart-${space}-${index}`),
  origin: "auto",
  partId: partId(`schaller-${(index % 4) + 1}x2`),
  mount:
    index === 0
      ? {
          kind: "base",
          layoutGridId: layoutGridId(`grid-${space}`),
          cell: { x: 0, y: 1 },
        }
      : {
          kind: "loose",
          position: createUmPoint(
            micrometres((index % 6) * 101_600),
            micrometres(Math.floor(index / 6) * 80_010),
          ),
        },
  rotation: index % 2 === 0 ? 0 : 90,
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

const grid = (space: number): LayoutGrid => ({
  id: layoutGridId(`grid-${space}`),
  origin: "user",
  gridId: gridId("gridfinity"),
  position: createUmPoint(micrometres(10_000), micrometres(0)),
  rotation: 90,
  cells: [
    { x: 0, y: 0, columns: 2, rows: 1 },
    { x: 0, y: 1, columns: 3, rows: 2 },
  ],
  base: {
    id: placedPartId(`base-${space}`),
    partId: partId("gridfinity-baseplate-thin"),
    largestPlate: { x: 2, y: 2 },
  },
  baseChoice: {
    partId: partId("gridfinity-baseplate-thin"),
    largestPlate: { x: 2, y: 2 },
  },
});

const drawer = (space: number, placedPartCount: number): Space => ({
  id: spaceId(`drawer-${space}`),
  groupId: groupId("chest"),
  name: `Drawer ${space}`,
  kind: "drawer",
  spaceTypeId: spaceTypeId("storklinta"),
  zones: [
    {
      id: zoneId("slide"),
      name: "Drawer slide",
      outline: createRect(
        micrometres(0),
        micrometres(0),
        micrometres(10_000),
        micrometres(400_050),
      ),
    },
  ],
  layout: {
    ...createEmptyLayout(),
    grids: [grid(space)],
    placedParts: Array.from({ length: placedPartCount }, (_, i) =>
      placedPart(space, i),
    ),
  },
});

export const chestProject = (
  id = "home",
  name = "Home",
  placedPartsPerDrawer = 30,
): Project => ({
  ...createEmptyProject(projectId(id), name, "in"),
  groups: [
    {
      id: groupId("chest"),
      name: "STORKLINTA chest",
    },
  ],
  spaceTypes: [
    {
      id: spaceTypeId("storklinta"),
      name: "STORKLINTA drawer",
      outline,
      usableHeight: micrometres(152_400),
    },
  ],
  spaces: [1, 2, 3].map((n) => drawer(n, placedPartsPerDrawer)),
  rules: [
    {
      id: ruleId("keep-bins"),
      scope: projectScope(projectId(id)),
      strength: "hard",
      content: {
        kind: "keepAtLeast",
        partId: partId("schaller-1x2"),
        count: 2,
        per: "total",
      },
    },
    {
      id: ruleId("slide"),
      scope: zoneScope(spaceId("drawer-1"), zoneId("slide")),
      strength: "hard",
      content: { kind: "maxHeight", maxHeight: micrometres(0) },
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
  spaceEffects: [],
  constraintEffects: [],
});

export const renameEvents = (count: number): readonly Event[] =>
  Array.from({ length: count }, (_, i) => renameEvent(i));
