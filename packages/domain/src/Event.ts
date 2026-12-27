import { z } from "zod";
import { ConstraintSchema } from "./Constraints";
import { ConstraintIdSchema, EventIdSchema, SurfaceIdSchema } from "./Ids";
import {
  DisplayUnitSchema,
  GroupSchema,
  SurfaceSchema,
  SurfaceShapeSchema,
} from "./Planning";
import type { Project } from "./Project";

/** Affected slices of a {@link Project} recorded inside an event delta. */
export const ProjectSliceSchema = z
  .object({
    name: z.string().min(1).optional(),
    displayUnit: DisplayUnitSchema.optional(),
    groups: z.array(GroupSchema).readonly().optional(),
    surfaceShapes: z.array(SurfaceShapeSchema).readonly().optional(),
    surfaces: z.array(SurfaceSchema).readonly().optional(),
    constraints: z.array(ConstraintSchema).readonly().optional(),
  })
  .readonly();

export type ProjectSlice = z.infer<typeof ProjectSliceSchema>;

/** Compact `{ before, after }` snapshot-delta pair for deterministic undo/redo. */
export type SnapshotDelta<T> = {
  readonly before: T;
  readonly after: T;
};

/** Impact of a command on one surface. */
export const SurfaceEffectSchema = z
  .object({
    surfaceId: SurfaceIdSchema,
    placementsAdded: z.number().int().nonnegative(),
    placementsRemoved: z.number().int().nonnegative(),
    placementsMoved: z.number().int().nonnegative(),
    gapAreaChanged: z.boolean(),
  })
  .readonly();

export type SurfaceEffect = z.infer<typeof SurfaceEffectSchema>;

export const ConstraintEffectStatusSchema = z.enum([
  "satisfied",
  "violated",
  "conflict",
]);

export type ConstraintEffectStatus = z.infer<
  typeof ConstraintEffectStatusSchema
>;

/** Impact of a command on one constraint. */
export const ConstraintEffectSchema = z
  .object({
    constraintId: ConstraintIdSchema,
    status: ConstraintEffectStatusSchema,
    reason: z.string().min(1).optional(),
  })
  .readonly();

export type ConstraintEffect = z.infer<typeof ConstraintEffectSchema>;

export const EventDeltaSchema = z
  .object({
    before: ProjectSliceSchema,
    after: ProjectSliceSchema,
  })
  .readonly();

/** Recorded project change carrying `{ before, after }` snapshot-delta and effects. */
export const EventSchema = z
  .object({
    id: EventIdSchema,
    parentId: EventIdSchema.nullable(),
    command: z.string().min(1),
    timestamp: z.string().min(1),
    delta: EventDeltaSchema,
    surfaceEffects: z.array(SurfaceEffectSchema).readonly(),
    constraintEffects: z.array(ConstraintEffectSchema).readonly(),
  })
  .readonly();

export type Event = z.infer<typeof EventSchema>;

/** Apply a {@link ProjectSlice} immutably over a {@link Project}. */
export const applyProjectSlice = (
  project: Project,
  slice: ProjectSlice,
): Project => ({
  id: project.id,
  name: slice.name ?? project.name,
  displayUnit: slice.displayUnit ?? project.displayUnit,
  groups: slice.groups ?? project.groups,
  surfaceShapes: slice.surfaceShapes ?? project.surfaceShapes,
  surfaces: slice.surfaces ?? project.surfaces,
  constraints: slice.constraints ?? project.constraints,
});
