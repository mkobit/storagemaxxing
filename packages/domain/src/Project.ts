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
import type { ScopeContext } from "./Scope";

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
});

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
