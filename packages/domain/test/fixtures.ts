import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import type { Rule, RuleContent } from "../src/Rules";
import type { Event } from "../src/Event";
import {
  ruleId,
  eventId,
  groupId,
  partId,
  placedPartId,
  projectId,
  spaceId,
  spaceTypeId,
  zoneId,
} from "../src/Ids";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type PlacedPart,
} from "../src/PlacedPart";
import { createEmptyLayout, type Space, type SpaceType } from "../src/Planning";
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

export const part = (id: string): PlacedPart => ({
  kind: "catalog",
  id: placedPartId(id),
  origin: "auto",
  partId: partId("bin-1x1"),
  mount: {
    kind: "loose",
    position: { x: micrometres(0), y: micrometres(0) },
  },
  rotation: 0,
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

export const spaceType: SpaceType = {
  id: spaceTypeId("spaceType"),
  name: "Drawer",
  outline: rect(0, 0, 100, 100),
  usableHeight: micrometres(50),
};

export const drawer = (id: string, group = "chest"): Space => ({
  id: spaceId(id),
  groupId: groupId(group),
  name: id,
  kind: "drawer",
  spaceTypeId: spaceType.id,
  zones: [{ id: zoneId(`${id}-all`), name: "All", outline: spaceType.outline }],
  layout: { ...createEmptyLayout(), placedParts: [part(`${id}-part`)] },
});

export const ungroupedDrawer = (id: string): Space => {
  const { groupId: group, ...rest } = drawer(id);
  return rest;
};

export const rule = (
  id: string,
  scope: Scope,
  value: RuleContent,
  strength: Rule["strength"] = "hard",
): Rule => ({
  id: ruleId(id),
  scope,
  strength,
  content: value,
});

export const home = (): Project => ({
  ...createEmptyProject(projectId("home"), "Home"),
  groups: [{ id: groupId("chest"), name: "Chest" }],
  spaceTypes: [spaceType],
  spaces: [drawer("a"), drawer("b"), drawer("c")],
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
