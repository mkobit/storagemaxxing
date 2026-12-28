import { z } from "zod";
import { ConstraintSchema } from "./Constraints";
import {
  ProjectIdSchema,
  type AreaId,
  type ProjectId,
  type SurfaceId,
} from "./Ids";
import {
  DisplayUnitSchema,
  GroupSchema,
  SurfaceSchema,
  SurfaceShapeSchema,
  type DisplayUnit,
} from "./Planning";
import { PartLinksSchema } from "./PartLinks";
import { scopeMatchesContext, type Scope, type ScopeContext } from "./Scope";

/** Root planning aggregate holding groups, shapes, surfaces, and scoped constraints. */
export const ProjectSchema = z
  .object({
    id: ProjectIdSchema,
    name: z.string().min(1),
    displayUnit: DisplayUnitSchema,
    groups: z.array(GroupSchema).readonly(),
    surfaceShapes: z.array(SurfaceShapeSchema).readonly(),
    surfaces: z.array(SurfaceSchema).readonly(),
    constraints: z.array(ConstraintSchema).readonly(),
    /** Links that the user put in place of catalog links. */
    partLinks: PartLinksSchema,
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
  surfaceShapes: [],
  surfaces: [],
  constraints: [],
  partLinks: {},
});

/** Surfaces that `scope` covers, in project order. */
export const listScopeSurfaces = (
  project: Project,
  scope: Scope,
): readonly Project["surfaces"][number][] =>
  project.surfaces.filter((surface) =>
    scopeMatchesContext(scope, {
      projectId: project.id,
      groupId: surface.groupId,
      surfaceId: surface.id,
      areaId: surface.areas.find(
        (area) => scope.kind === "area" && area.id === scope.areaId,
      )?.id,
    }),
  );

/** Build the {@link ScopeContext} for a surface (and optional area) within `project`. */
export const findSurfaceScopeContext = (
  project: Project,
  surfaceId: SurfaceId,
  areaId?: AreaId,
): ScopeContext | null => {
  const surface = project.surfaces.find((s) => s.id === surfaceId);
  if (surface === undefined) return null;
  return areaId === undefined
    ? {
        projectId: project.id,
        groupId: surface.groupId,
        surfaceId: surface.id,
      }
    : {
        projectId: project.id,
        groupId: surface.groupId,
        surfaceId: surface.id,
        areaId,
      };
};
