import { z } from "zod";
import {
  MicrometresSchema,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import { OutlineSchema, type Rect } from "@storagemaxxing/geometry/Outline";
import { GridIdSchema, GridInstallationIdSchema, PartIdSchema } from "./Ids";

/** Exact 2D coordinate in integer {@link Micrometres}, relative to a surface origin. */
export const UmPointSchema = z
  .object({
    x: MicrometresSchema,
    y: MicrometresSchema,
  })
  .readonly();

export type UmPoint = z.infer<typeof UmPointSchema>;

export const createUmPoint = (x: Micrometres, y: Micrometres): UmPoint =>
  UmPointSchema.parse({ x, y });

const GridRectSchema = OutlineSchema.refine(
  (outline): outline is Rect => outline.kind === "rect",
  { message: "Grid extent must be a rectangle" },
);

/** Typed print-bed split strategy for oversized grid installations. */
export const PrintBedSplitStrategySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }).readonly(),
  z
    .object({
      kind: z.literal("uniformGrid"),
      maxTileCellsX: z.number().int().positive(),
      maxTileCellsY: z.number().int().positive(),
    })
    .readonly(),
  z
    .object({
      kind: z.literal("custom"),
      tileExtents: z.array(GridRectSchema).readonly(),
    })
    .readonly(),
]);

export type PrintBedSplitStrategy = z.infer<typeof PrintBedSplitStrategySchema>;

/** Optional grid mounted at a position and extent on a surface. */
export const GridInstallationSchema = z
  .object({
    id: GridInstallationIdSchema,
    gridId: GridIdSchema,
    position: UmPointSchema,
    extent: GridRectSchema,
    tilePartId: PartIdSchema.optional(),
    splitStrategy: PrintBedSplitStrategySchema,
  })
  .readonly();

export type GridInstallation = z.infer<typeof GridInstallationSchema>;
