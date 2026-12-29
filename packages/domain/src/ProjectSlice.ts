import { z } from "zod";
import { RuleSchema } from "./Rules";
import {
  RuleIdSchema,
  GroupIdSchema,
  InventoryItemIdSchema,
  PartIdSchema,
  SpaceIdSchema,
  SpaceTypeIdSchema,
  SystemIdSchema,
} from "./Ids";
import { ImportedSystemSchema } from "./ImportedSystem";
import { InventoryItemSchema } from "./Inventory";
import { PartLinkSchema } from "./PartLinks";
import { PartLookSchema } from "./PartLook";
import {
  DisplayUnitSchema,
  GroupSchema,
  SpaceSchema,
  SpaceTypeSchema,
} from "./Planning";
import type { Project } from "./Project";
import { isSameData } from "./SameData";

type Identified = { readonly id: string };

/**
 * The changed entities of one collection, by ID. `null` means that the entity
 * does not exist on this side. `order` is the list of all IDs, and is present
 * only when the list changed.
 */
type EntityChanges<T extends Identified> = {
  readonly byId: Readonly<Record<string, T | null>>;
  readonly order?: readonly T["id"][];
};

const entityChangesSchema = <T extends Identified, I extends z.ZodType>(
  entity: z.ZodType<T>,
  id: I,
) =>
  z
    .object({
      byId: z
        .record(z.string().min(1), entity.nullable())
        .refine(
          (byId) =>
            Object.entries(byId).every(
              ([key, value]) => value === null || value.id === key,
            ),
          { message: "Entity key must be the ID of the entity" },
        )
        .readonly(),
      order: z.array(id).readonly().optional(),
    })
    .readonly();

/** The changed parts of a {@link Project}, for one side of a delta. */
export const ProjectSliceSchema = z
  .object({
    name: z.string().min(1).optional(),
    displayUnit: DisplayUnitSchema.optional(),
    groups: entityChangesSchema(GroupSchema, GroupIdSchema).optional(),
    spaceTypes: entityChangesSchema(
      SpaceTypeSchema,
      SpaceTypeIdSchema,
    ).optional(),
    spaces: entityChangesSchema(SpaceSchema, SpaceIdSchema).optional(),
    rules: entityChangesSchema(RuleSchema, RuleIdSchema).optional(),
    /** By part ID. `null` means that there is no user link. */
    partLinks: z
      .record(PartIdSchema, PartLinkSchema.nullable())
      .readonly()
      .optional(),
    importedSystems: entityChangesSchema(
      ImportedSystemSchema,
      SystemIdSchema,
    ).optional(),
    inventory: entityChangesSchema(
      InventoryItemSchema,
      InventoryItemIdSchema,
    ).optional(),
    /** By part ID. `null` means that the type has no look. */
    partLooks: z
      .record(PartIdSchema, PartLookSchema.nullable())
      .readonly()
      .optional(),
  })
  .readonly();

export type ProjectSlice = z.infer<typeof ProjectSliceSchema>;

/** Compact `{ before, after }` snapshot-delta pair for deterministic undo/redo. */
export type SnapshotDelta<T> = {
  readonly before: T;
  readonly after: T;
};

const isPresent = <T>(value: T | null | undefined): value is T =>
  value !== null && value !== undefined;

const byIdMap = <T extends Identified>(
  items: readonly T[],
): ReadonlyMap<string, T> => new Map(items.map((item) => [item.id, item]));

const applyEntities = <T extends Identified>(
  current: readonly T[],
  changes: EntityChanges<T> | undefined,
): readonly T[] => {
  if (changes === undefined) return current;
  const merged = new Map<string, T | null>([
    ...byIdMap(current),
    ...Object.entries(changes.byId),
  ]);
  const ids = new Set([...(changes.order ?? []), ...merged.keys()]);
  return [...ids].map((id) => merged.get(id)).filter(isPresent);
};

/** Values by part ID, for example links. */
const applyRecord = <T>(
  current: Readonly<Record<string, T>>,
  changes: Readonly<Record<string, T | null>> | undefined,
): Readonly<Record<string, T>> =>
  changes === undefined
    ? current
    : Object.fromEntries(
        Object.entries<T | null>({ ...current, ...changes }).flatMap(
          ([id, value]) => (value === null ? [] : [[id, value]]),
        ),
      );

/**
 * Apply one side of a delta to a project. Entities that the slice does not
 * name stay as they are.
 */
export const applyProjectSlice = (
  project: Project,
  slice: ProjectSlice,
): Project => ({
  id: project.id,
  name: slice.name ?? project.name,
  displayUnit: slice.displayUnit ?? project.displayUnit,
  groups: applyEntities(project.groups, slice.groups),
  spaceTypes: applyEntities(project.spaceTypes, slice.spaceTypes),
  spaces: applyEntities(project.spaces, slice.spaces),
  rules: applyEntities(project.rules, slice.rules),
  partLinks: applyRecord(project.partLinks, slice.partLinks),
  importedSystems: applyEntities(
    project.importedSystems,
    slice.importedSystems,
  ),
  inventory: applyEntities(project.inventory, slice.inventory),
  partLooks: applyRecord(project.partLooks, slice.partLooks),
});

const diffEntities = <T extends Identified>(
  before: readonly T[],
  after: readonly T[],
): SnapshotDelta<EntityChanges<T>> | undefined => {
  const old = byIdMap(before);
  const next = byIdMap(after);
  const changed = [...new Set([...old.keys(), ...next.keys()])].filter(
    (id) => !isSameData(old.get(id), next.get(id)),
  );
  const reordered = !isSameData(
    before.map((item) => item.id),
    after.map((item) => item.id),
  );
  const side = (
    items: ReadonlyMap<string, T>,
    list: readonly T[],
  ): EntityChanges<T> => ({
    byId: Object.fromEntries(changed.map((id) => [id, items.get(id) ?? null])),
    ...(reordered ? { order: list.map((item) => item.id) } : {}),
  });
  return changed.length === 0 && !reordered
    ? undefined
    : { before: side(old, before), after: side(next, after) };
};

const diffRecord = <T>(
  before: Readonly<Record<string, T>>,
  after: Readonly<Record<string, T>>,
): SnapshotDelta<Readonly<Record<string, T | null>>> | undefined => {
  const old = new Map<string, T>(Object.entries(before));
  const next = new Map<string, T>(Object.entries(after));
  const changed = [...new Set([...old.keys(), ...next.keys()])].filter(
    (id) => !isSameData(old.get(id), next.get(id)),
  );
  const side = (values: ReadonlyMap<string, T>) =>
    Object.fromEntries(changed.map((id) => [id, values.get(id) ?? null]));
  return changed.length === 0
    ? undefined
    : { before: side(old), after: side(next) };
};

const diffSettings = (from: Project, to: Project): ProjectSlice => ({
  ...(from.name === to.name ? {} : { name: from.name }),
  ...(from.displayUnit === to.displayUnit
    ? {}
    : { displayUnit: from.displayUnit }),
});

const diffTypes = (
  before: Project,
  after: Project,
): SnapshotDelta<ProjectSlice> => {
  const systems = diffEntities(before.importedSystems, after.importedSystems);
  const inventory = diffEntities(before.inventory, after.inventory);
  const looks = diffRecord(before.partLooks, after.partLooks);
  const sideOf = (side: keyof SnapshotDelta<unknown>): ProjectSlice => ({
    ...(systems && { importedSystems: systems[side] }),
    ...(inventory && { inventory: inventory[side] }),
    ...(looks && { partLooks: looks[side] }),
  });
  return { before: sideOf("before"), after: sideOf("after") };
};

/**
 * The delta between two versions of one project. It contains only what changed.
 * IDs must be unique in each collection (see `validateProject`).
 */
export const diffProjects = (
  before: Project,
  after: Project,
): SnapshotDelta<ProjectSlice> => {
  const groups = diffEntities(before.groups, after.groups);
  const spaceTypes = diffEntities(before.spaceTypes, after.spaceTypes);
  const spaces = diffEntities(before.spaces, after.spaces);
  const rules = diffEntities(before.rules, after.rules);
  const links = diffRecord(before.partLinks, after.partLinks);
  const types = diffTypes(before, after);
  const sideOf = (
    side: keyof SnapshotDelta<unknown>,
    settings: ProjectSlice,
  ): ProjectSlice => ({
    ...settings,
    ...(groups && { groups: groups[side] }),
    ...(spaceTypes && { spaceTypes: spaceTypes[side] }),
    ...(spaces && { spaces: spaces[side] }),
    ...(rules && { rules: rules[side] }),
    ...(links && { partLinks: links[side] }),
    ...types[side],
  });
  return {
    before: sideOf("before", diffSettings(before, after)),
    after: sideOf("after", diffSettings(after, before)),
  };
};
