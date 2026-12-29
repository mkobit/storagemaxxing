import { z } from "zod";
import {
  GridIdSchema,
  LayoutGridIdSchema,
  PartIdSchema,
  PlacedPartIdSchema,
} from "./Ids";
import { OriginSchema } from "./Origin";
import { RotationQuarterTurnsSchema } from "./Rotation";
import { isSameData } from "./SameData";
import { UmPointSchema } from "./UmPoint";

const CellCountSchema = z.number().int().positive();

/** One cell of a layout grid. It can be negative when a grid grows. */
export const CellSchema = z
  .object({ x: z.number().int(), y: z.number().int() })
  .readonly();

/** A size in cells. */
export const CellSizeSchema = z
  .object({ x: CellCountSchema, y: CellCountSchema })
  .readonly();

export type CellSize = z.infer<typeof CellSizeSchema>;

const CellRectSchema = z
  .object({
    x: z.number().int(),
    y: z.number().int(),
    columns: CellCountSchema,
    rows: CellCountSchema,
  })
  .readonly();

/** A rectangle of cells. */
export type CellRect = z.infer<typeof CellRectSchema>;

/**
 * A placed part of the kind base, which other parts sit on. It has the cells of
 * its grid and follows it, so it has no position of its own.
 */
const BaseSchema = z
  .object({
    /** Unique among the placed parts and the bases of the project. */
    id: PlacedPartIdSchema,
    /** A catalog part of the kind `base`. */
    partId: PartIdSchema,
    /** In cells of the base before its rotation. Absent: no limit. */
    largestPlate: CellSizeSchema.optional(),
  })
  .readonly();

export type Base = z.infer<typeof BaseSchema>;

/** What the user decided about the base of a grid. */
const BaseChoiceSchema = z.union([
  /** The grid only aligns the parts. */
  z.literal("none"),
  z
    .object({
      partId: PartIdSchema,
      largestPlate: CellSizeSchema.optional(),
    })
    .readonly(),
]);

const areApart = (a: CellRect, b: CellRect): boolean =>
  a.x + a.columns <= b.x ||
  b.x + b.columns <= a.x ||
  a.y + a.rows <= b.y ||
  b.y + b.rows <= a.y;

/**
 * One use of a grid on a space: its pattern and its extent. Two grids that do
 * not align are two layout grids.
 */
export const LayoutGridSchema = z
  .object({
    id: LayoutGridIdSchema,
    /** `auto`: from fill. `user`: moved or rotated by the user. */
    origin: OriginSchema,
    gridId: GridIdSchema,
    /** The corner of the bounds of the cells, relative to the space. */
    position: UmPointSchema,
    rotation: RotationQuarterTurnsSchema,
    /** The cells that exist, before the rotation. Blocked cells are left out. */
    cells: z
      .array(CellRectSchema)
      .min(1)
      .refine(
        (cells) =>
          cells.every((a, i) =>
            cells.slice(i + 1).every((b) => areApart(a, b)),
          ),
        { message: "Each cell must be in only one rectangle" },
      )
      .readonly(),
    /** Absent: the grid only aligns the parts. */
    base: BaseSchema.optional(),
    /**
     * Absent: the app decides. It stays when the inventory or a height limit
     * takes the base away, so that the same base can come back.
     */
    baseChoice: BaseChoiceSchema.optional(),
  })
  .refine(
    ({ base, baseChoice }) =>
      base === undefined ||
      baseChoice === undefined ||
      (baseChoice !== "none" &&
        baseChoice.partId === base.partId &&
        isSameData(baseChoice.largestPlate, base.largestPlate)),
    { message: "The base must agree with the choice of the user" },
  )
  .readonly();

export type LayoutGrid = z.infer<typeof LayoutGridSchema>;
