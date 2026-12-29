import { z } from "zod";
import { OutlineSchema } from "@storagemaxxing/geometry/Outline";
import {
  PartIdSchema,
  RuleIdSchema,
  KeepTogetherGroupIdSchema,
  PlacedPartIdSchema,
  SpaceIdSchema,
  ZoneIdSchema,
} from "./Ids";

/** How a command changed one space. */
const SpaceChangeSchema = z.enum(["added", "removed", "resized", "changed"]);

export type SpaceChange = z.infer<typeof SpaceChangeSchema>;

/** Impact of a command on one space. */
export const SpaceEffectSchema = z
  .object({
    spaceId: SpaceIdSchema,
    change: SpaceChangeSchema,
    placedPartsAdded: z.number().int().nonnegative(),
    placedPartsRemoved: z.number().int().nonnegative(),
    placedPartsMoved: z.number().int().nonnegative(),
    gapAreaChanged: z.boolean(),
  })
  .readonly();

export type SpaceEffect = z.infer<typeof SpaceEffectSchema>;

const ConstraintEffectStatusSchema = z.enum([
  "satisfied",
  "violated",
  "conflict",
]);

export const ConflictReasonSchema = z.enum([
  "overlap",
  /** A maximum height of 0 blocks the place. */
  "obstructed",
  "outside-space",
  "too-high",
  "not-adjacent",
  "system-not-allowed",
  "count-not-met",
  "crosses-zone-edge",
  "left-open",
  /** More of a part is placed than the inventory has. */
  "above-inventory-count",
  /** The part cannot sit there, for example because it needs a base. */
  "mount-not-permitted",
  /** The part uses a cell that its grid does not have. */
  "outside-grid",
]);

export type ConflictReason = z.infer<typeof ConflictReasonSchema>;

/**
 * What an effect is about. `placedPart` is a part without a related setting,
 * for example one of two user parts that overlap. `zone` is a zone that goes
 * outside its space. `inventory` is the count of one part, for the project.
 */
const ConstraintTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("rule"), ruleId: RuleIdSchema }).readonly(),
  z
    .object({ kind: z.literal("placedPart"), placedPartId: PlacedPartIdSchema })
    .readonly(),
  z
    .object({
      kind: z.literal("setting"),
      placedPartId: PlacedPartIdSchema,
      setting: z.enum(["fixedPosition", "fixedSize", "fixedSpace"]),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("zone"),
      spaceId: SpaceIdSchema,
      zoneId: ZoneIdSchema,
    })
    .readonly(),
  z.object({ kind: z.literal("inventory"), partId: PartIdSchema }).readonly(),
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
  spaceId: SpaceIdSchema.optional(),
  placedPartIds: z.array(PlacedPartIdSchema).readonly(),
  outline: OutlineSchema.optional(),
};

/** Impact of a command on one rule, part, or keep-together group. */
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
