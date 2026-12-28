import { z } from "zod";
import { OutlineSchema } from "@storagemaxxing/geometry/Outline";
import {
  ConstraintIdSchema,
  KeepTogetherGroupIdSchema,
  PlacementIdSchema,
  SurfaceIdSchema,
} from "./Ids";

/** How a command changed one surface. */
const SurfaceChangeSchema = z.enum(["added", "removed", "resized", "changed"]);

export type SurfaceChange = z.infer<typeof SurfaceChangeSchema>;

/** Impact of a command on one surface. */
export const SurfaceEffectSchema = z
  .object({
    surfaceId: SurfaceIdSchema,
    change: SurfaceChangeSchema,
    placementsAdded: z.number().int().nonnegative(),
    placementsRemoved: z.number().int().nonnegative(),
    placementsMoved: z.number().int().nonnegative(),
    gapAreaChanged: z.boolean(),
  })
  .readonly();

export type SurfaceEffect = z.infer<typeof SurfaceEffectSchema>;

const ConstraintEffectStatusSchema = z.enum([
  "satisfied",
  "violated",
  "conflict",
]);

export const ConflictReasonSchema = z.enum([
  "overlap",
  "obstructed",
  "outside-surface",
  "too-high",
  "not-adjacent",
  "system-not-allowed",
  "count-not-met",
  "crosses-area-edge",
]);

export type ConflictReason = z.infer<typeof ConflictReasonSchema>;

/**
 * What an effect is about. `placement` is a box without a related constraint,
 * for example one of two user boxes that overlap.
 */
const ConstraintTargetSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("rule"), constraintId: ConstraintIdSchema })
    .readonly(),
  z
    .object({ kind: z.literal("placement"), placementId: PlacementIdSchema })
    .readonly(),
  z
    .object({
      kind: z.literal("placementConstraint"),
      placementId: PlacementIdSchema,
      constraint: z.enum(["fixedPosition", "fixedSize", "fixedSurface"]),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("keepTogether"),
      groupId: KeepTogetherGroupIdSchema,
    })
    .readonly(),
]);

export type ConstraintTarget = z.infer<typeof ConstraintTargetSchema>;

const SharedEffectFields = {
  target: ConstraintTargetSchema,
  surfaceId: SurfaceIdSchema.optional(),
  placementIds: z.array(PlacementIdSchema).readonly(),
  outline: OutlineSchema.optional(),
};

/** Impact of a command on one rule, box, or keep-together group. */
export const ConstraintEffectSchema = z.discriminatedUnion("status", [
  z
    .object({
      status: ConstraintEffectStatusSchema.extract(["satisfied"]),
      ...SharedEffectFields,
    })
    .readonly(),
  z
    .object({
      status: ConstraintEffectStatusSchema.extract(["violated", "conflict"]),
      reason: ConflictReasonSchema,
      ...SharedEffectFields,
    })
    .readonly(),
]);

export type ConstraintEffect = z.infer<typeof ConstraintEffectSchema>;
