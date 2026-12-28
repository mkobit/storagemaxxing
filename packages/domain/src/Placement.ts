import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";
import {
  createRect,
  OutlineSchema,
  type Outline,
  type Rect,
} from "@storagemaxxing/geometry/Outline";
import { PartColorSchema } from "./Colors";
import { UmPointSchema } from "./GridInstallation";
import {
  DividerIdSchema,
  KeepTogetherGroupIdSchema,
  PartIdSchema,
  PlacementIdSchema,
} from "./Ids";

const PositiveUmSchema = MicrometresSchema.refine((v) => v > 0, {
  message: "Dimension must be positive",
});

export const RotationQuarterTurnsSchema = z.union([
  z.literal(0),
  z.literal(90),
  z.literal(180),
  z.literal(270),
]);

export type RotationQuarterTurns = z.infer<typeof RotationQuarterTurnsSchema>;

/** Opaque parametric override value validated against part schemas in `packages/catalog`. */
export const ParamValueSchema = z.union([
  MicrometresSchema,
  z.number(),
  z.string(),
]);

export type ParamValue = z.infer<typeof ParamValueSchema>;

/** Group adjacency constraint (`mode: "adjacent"` for MVP). */
export const KeepTogetherConstraintSchema = z
  .object({
    groupId: KeepTogetherGroupIdSchema,
    mode: z.literal("adjacent"),
  })
  .readonly();

export type KeepTogetherConstraint = z.infer<
  typeof KeepTogetherConstraintSchema
>;

/**
 * Four independent placement constraints.
 * There is intentionally no single `locked` boolean.
 */
export const PlacementConstraintsSchema = z
  .object({
    fixedPosition: z.boolean(),
    fixedSize: z.boolean(),
    fixedSurface: z.boolean(),
    keepTogether: KeepTogetherConstraintSchema.optional(),
  })
  .readonly();

export type PlacementConstraints = z.infer<typeof PlacementConstraintsSchema>;

export const DEFAULT_PLACEMENT_CONSTRAINTS: PlacementConstraints = {
  fixedPosition: false,
  fixedSize: false,
  fixedSurface: false,
};

/** `auto`: from fill. `user`: added, moved, rotated, or swapped by the user. */
const PlacementOriginSchema = z.enum(["auto", "user"]);

export type PlacementOrigin = z.infer<typeof PlacementOriginSchema>;

const SharedPlacementFields = {
  id: PlacementIdSchema,
  origin: PlacementOriginSchema,
  /**
   * Minimum corner of the rotated nominal footprint (body plus clearance),
   * relative to the surface.
   */
  position: UmPointSchema,
  rotation: RotationQuarterTurnsSchema,
  label: z.string().min(1).optional(),
  partColor: PartColorSchema.optional(),
  constraints: PlacementConstraintsSchema,
};

/** Placement backed by a catalog part with optional opaque parameter overrides. */
export const CatalogPlacementSchema = z
  .object({
    kind: z.literal("catalog"),
    ...SharedPlacementFields,
    partId: PartIdSchema,
    params: z.record(z.string(), ParamValueSchema).readonly().optional(),
    plugClearance: OutlineSchema.optional(),
  })
  .readonly();

export type CatalogPlacement = z.infer<typeof CatalogPlacementSchema>;

/** User-defined container placement without a catalog part. */
export const CustomPlacementSchema = z
  .object({
    kind: z.literal("custom"),
    ...SharedPlacementFields,
    width: PositiveUmSchema,
    depth: PositiveUmSchema,
    height: PositiveUmSchema,
  })
  .readonly();

export type CustomPlacement = z.infer<typeof CustomPlacementSchema>;

/** Discriminated union of placements (`catalog` vs `custom`). */
export const PlacementSchema = z.discriminatedUnion("kind", [
  CatalogPlacementSchema,
  CustomPlacementSchema,
]);

export type Placement = z.infer<typeof PlacementSchema>;

/** Linear wall segment geometry for divider parts. */
export const DividerSegmentSchema = z
  .object({
    id: DividerIdSchema,
    partId: PartIdSchema.optional(),
    start: UmPointSchema,
    end: UmPointSchema,
    thickness: PositiveUmSchema,
    height: PositiveUmSchema,
  })
  .readonly();

export type DividerSegment = z.infer<typeof DividerSegmentSchema>;

export const isCatalogPlacement = (
  placement: Placement,
): placement is CatalogPlacement => placement.kind === "catalog";

export const isCustomPlacement = (
  placement: Placement,
): placement is CustomPlacement => placement.kind === "custom";

/** True when a refill must keep the placement as it is. */
export const isKeptOnRefill = (placement: Placement): boolean => {
  const { fixedPosition, fixedSize, fixedSurface, keepTogether } =
    placement.constraints;
  return [
    placement.origin === "user",
    fixedPosition,
    fixedSize,
    fixedSurface,
    keepTogether !== undefined,
    placement.label !== undefined,
    placement.partColor !== undefined,
  ].includes(true);
};

/** Return the holder plug clearance zone when present, separate from part body geometry. */
export const getHolderClearanceZone = (placement: Placement): Outline | null =>
  placement.kind === "catalog" ? (placement.plugClearance ?? null) : null;

/** Compute the axis-aligned footprint of a custom placement after quarter-turn rotation. */
export const customPlacementFootprint = (placement: CustomPlacement): Rect => {
  const rotated = placement.rotation === 90 || placement.rotation === 270;
  return createRect(
    placement.position.x,
    placement.position.y,
    rotated ? placement.depth : placement.width,
    rotated ? placement.width : placement.depth,
  );
};

/** True when a divider segment has non-zero length and positive thickness and height. */
export const isValidDividerSegment = (segment: DividerSegment): boolean => {
  const hasLength =
    segment.start.x !== segment.end.x || segment.start.y !== segment.end.y;
  return hasLength && segment.thickness > 0 && segment.height > 0;
};
