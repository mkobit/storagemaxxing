import { z } from "zod";
import { NonNegativeLengthSchema } from "./CatalogLength";
import { EvidenceStatusSchema } from "./Evidence";
import { GridIdSchema, LayoutGridIdSchema, PartIdSchema } from "./Ids";
import { CellSchema, CellSizeSchema } from "./LayoutGrid";
import { UmPointSchema } from "./UmPoint";

/** How much a base lifts the part on it, which can go into the base. */
const HeightOffsetSchema = z
  .object({
    length: NonNegativeLengthSchema,
    evidence: EvidenceStatusSchema,
    note: z.string().min(1).optional(),
  })
  .readonly();

/**
 * One way that a catalog part can sit. It names the grid or the base that it
 * needs, because an equal pitch does not prove that a part fits.
 */
export const MountSchema = z.discriminatedUnion("kind", [
  /** On the space itself, at each position. */
  z.object({ kind: z.literal("loose") }).readonly(),
  /** On the cells of a grid that has no base. */
  z
    .object({
      kind: z.literal("grid"),
      gridId: GridIdSchema,
      cells: CellSizeSchema,
    })
    .readonly(),
  /** On the cells of a base of this type. */
  z
    .object({
      kind: z.literal("base"),
      basePartId: PartIdSchema,
      cells: CellSizeSchema,
      /** Absent: no source gives it. Do not use the thickness of the base. */
      heightOffset: HeightOffsetSchema.optional(),
    })
    .readonly(),
]);

export type Mount = z.infer<typeof MountSchema>;

const onGridShape = {
  layoutGridId: LayoutGridIdSchema,
  /** The first cell of the part, before the rotation of the grid. */
  cell: CellSchema,
};

/**
 * The mount that a placed part uses. A loose part has a position on the space.
 * Each other part has a cell, so it moves and turns with its grid.
 */
export const PlacedMountSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("loose"),
      /** Corner of the rotated body plus clearance, relative to the space. */
      position: UmPointSchema,
    })
    .readonly(),
  z.object({ kind: z.literal("grid"), ...onGridShape }).readonly(),
  /** On the base of this grid. */
  z.object({ kind: z.literal("base"), ...onGridShape }).readonly(),
]);

export type PlacedMount = z.infer<typeof PlacedMountSchema>;
