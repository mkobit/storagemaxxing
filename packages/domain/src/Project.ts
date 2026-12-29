import { z } from "zod";
import { RuleSchema } from "./Rules";
import {
  ProjectIdSchema,
  type ProjectId,
  type SpaceId,
  type ZoneId,
} from "./Ids";
import {
  DisplayUnitSchema,
  GroupSchema,
  SpaceSchema,
  SpaceTypeSchema,
  type DisplayUnit,
} from "./Planning";
import { ImportedSystemSchema } from "./ImportedSystem";
import { InventoryItemSchema } from "./Inventory";
import { PartLinksSchema } from "./PartLinks";
import { PartLooksSchema } from "./PartLook";
import { scopeMatchesContext, type Scope, type ScopeContext } from "./Scope";

/** Root planning aggregate holding groups, space types, spaces, and scoped rules. */
export const ProjectSchema = z
  .object({
    id: ProjectIdSchema,
    name: z.string().min(1),
    displayUnit: DisplayUnitSchema,
    groups: z.array(GroupSchema).readonly(),
    spaceTypes: z.array(SpaceTypeSchema).readonly(),
    spaces: z.array(SpaceSchema).readonly(),
    rules: z.array(RuleSchema).readonly(),
    /** Links that the user put in place of catalog links. */
    partLinks: PartLinksSchema,
    /** Systems that the user imported. The built-in ones are not saved. */
    importedSystems: z.array(ImportedSystemSchema).readonly(),
    /** What the project can use. A part that is not in it has no limit. */
    inventory: z.array(InventoryItemSchema).readonly(),
    partLooks: PartLooksSchema,
  })
  .readonly();

export type Project = z.infer<typeof ProjectSchema>;

/** Create an empty immutable {@link Project}. */
export const createEmptyProject = (
  id: ProjectId,
  name: string,
  displayUnit: DisplayUnit = "mm",
): Project => ({
  id,
  name,
  displayUnit,
  groups: [],
  spaceTypes: [],
  spaces: [],
  rules: [],
  partLinks: {},
  importedSystems: [],
  inventory: [],
  partLooks: {},
});

/** Spaces that `scope` covers, in project order. */
export const listScopeSpaces = (
  project: Project,
  scope: Scope,
): readonly Project["spaces"][number][] =>
  project.spaces.filter((space) =>
    scopeMatchesContext(scope, {
      projectId: project.id,
      groupId: space.groupId,
      spaceId: space.id,
      zoneIds: space.zones.map((zone) => zone.id),
    }),
  );

/**
 * Build the {@link ScopeContext} for a space within `project`, and optionally
 * for the zones around a location in it, with the inner zone first.
 */
export const findSpaceScopeContext = (
  project: Project,
  spaceId: SpaceId,
  zoneIds?: readonly ZoneId[],
): ScopeContext | null => {
  const space = project.spaces.find((s) => s.id === spaceId);
  return space === undefined
    ? null
    : {
        projectId: project.id,
        groupId: space.groupId,
        spaceId: space.id,
        ...(zoneIds === undefined ? {} : { zoneIds }),
      };
};
