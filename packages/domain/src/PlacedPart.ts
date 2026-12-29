import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";
import { OutlineSchema, type Outline } from "@storagemaxxing/geometry/Outline";
import { PartColorSchema } from "./Colors";
import {
  DividerIdSchema,
  KeepTogetherGroupIdSchema,
  PartIdSchema,
  PlacedPartIdSchema,
} from "./Ids";
import { CellSizeSchema } from "./LayoutGrid";
import { PlacedMountSchema } from "./Mount";
import { OriginSchema } from "./Origin";
import { RotationQuarterTurnsSchema } from "./Rotation";
import { UmPointSchema } from "./UmPoint";

const PositiveUmSchema = MicrometresSchema.refine((v) => v > 0, {
  message: "Dimension must be positive",
});

/** Opaque parametric override value validated against part schemas in `packages/catalog`. */
export const ParamValueSchema = z.union([
  MicrometresSchema,
  z.number(),
  z.string(),
]);

export type ParamValue = z.infer<typeof ParamValueSchema>;

/** Group adjacency setting (`mode: "adjacent"` for MVP). */
export const KeepTogetherSettingSchema = z
  .object({
    groupId: KeepTogetherGroupIdSchema,
    mode: z.literal("adjacent"),
  })
  .readonly();

export type KeepTogetherSetting = z.infer<typeof KeepTogetherSettingSchema>;

/**
 * How strongly a placed part stays at its position. `prefer`: the user moved it
 * there by hand. `must`: the user pinned it, and only the user can release it.
 *
 * It holds the part on its base or grid, or on the space if the part is loose.
 * It does not hold the part in a zone or a space: a pinned part moves with its
 * base.
 */
const FixedPositionSchema = z.enum(["none", "prefer", "must"]);

export type FixedPosition = z.infer<typeof FixedPositionSchema>;

/**
 * Four independent settings of a placed part.
 * There is intentionally no single `locked` boolean.
 */
export const PlacedPartSettingsSchema = z
  .object({
    fixedPosition: FixedPositionSchema,
    fixedSize: z.boolean(),
    fixedSpace: z.boolean(),
    keepTogether: KeepTogetherSettingSchema.optional(),
  })
  .readonly();

export type PlacedPartSettings = z.infer<typeof PlacedPartSettingsSchema>;

export const DEFAULT_PLACED_PART_SETTINGS: PlacedPartSettings = {
  fixedPosition: "none",
  fixedSize: false,
  fixedSpace: false,
};

/** `auto`: from fill. `user`: added, moved, rotated, or swapped by the user. */
export type PlacedPartOrigin = z.infer<typeof OriginSchema>;

const SharedPlacedPartFields = {
  id: PlacedPartIdSchema,
  origin: OriginSchema,
  mount: PlacedMountSchema,
  /** Relative to the space, or to the grid that the part is on. */
  rotation: RotationQuarterTurnsSchema,
  label: z.string().min(1).optional(),
  partColor: PartColorSchema.optional(),
  settings: PlacedPartSettingsSchema,
};

/** Placed part backed by a catalog part with optional opaque parameter overrides. */
export const CatalogPlacedPartSchema = z
  .object({
    kind: z.literal("catalog"),
    ...SharedPlacedPartFields,
    partId: PartIdSchema,
    params: z.record(z.string(), ParamValueSchema).readonly().optional(),
    plugClearance: OutlineSchema.optional(),
  })
  .readonly();

export type CatalogPlacedPart = z.infer<typeof CatalogPlacedPartSchema>;

/** User-defined placed container without a catalog part. */
export const CustomPlacedPartSchema = z
  .object({
    kind: z.literal("custom"),
    ...SharedPlacedPartFields,
    width: PositiveUmSchema,
    depth: PositiveUmSchema,
    height: PositiveUmSchema,
    /** Room that it needs on each side. Absent: none. */
    clearancePerSide: MicrometresSchema.refine((v) => v >= 0).optional(),
    /** Its size on a grid or a base. Absent: it can only be loose. */
    cells: CellSizeSchema.optional(),
  })
  .readonly();

export type CustomPlacedPart = z.infer<typeof CustomPlacedPartSchema>;

/** Discriminated union of placed parts (`catalog` vs `custom`). */
export const PlacedPartSchema = z.discriminatedUnion("kind", [
  CatalogPlacedPartSchema,
  CustomPlacedPartSchema,
]);

export type PlacedPart = z.infer<typeof PlacedPartSchema>;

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

export const isCatalogPlacedPart = (
  placedPart: PlacedPart,
): placedPart is CatalogPlacedPart => placedPart.kind === "catalog";

export const isCustomPlacedPart = (
  placedPart: PlacedPart,
): placedPart is CustomPlacedPart => placedPart.kind === "custom";

/** True when a refill must keep the placed part as it is. */
export const isKeptOnRefill = (placedPart: PlacedPart): boolean => {
  const { fixedPosition, fixedSize, fixedSpace, keepTogether } =
    placedPart.settings;
  return [
    placedPart.origin === "user",
    fixedPosition !== "none",
    fixedSize,
    fixedSpace,
    keepTogether !== undefined,
    placedPart.label !== undefined,
    placedPart.partColor !== undefined,
  ].includes(true);
};

/** Return the holder plug clearance zone when present, separate from part body geometry. */
export const getHolderClearanceZone = (
  placedPart: PlacedPart,
): Outline | null =>
  placedPart.kind === "catalog" ? (placedPart.plugClearance ?? null) : null;

/** True when a divider segment has non-zero length and positive thickness and height. */
export const isValidDividerSegment = (segment: DividerSegment): boolean => {
  const hasLength =
    segment.start.x !== segment.end.x || segment.start.y !== segment.end.y;
  return hasLength && segment.thickness > 0 && segment.height > 0;
};
