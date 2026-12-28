import { z } from "zod";
import { PartIdSchema } from "@storagemaxxing/domain/Ids";
import { CatalogLinkSchema } from "./CatalogLink";
import { CatalogPriceSchema } from "./CatalogPrice";

/** Item that a rule adds to the BOM. It is not placed on a surface. */
export const HardwareItemSchema = z
  .object({
    id: PartIdSchema,
    name: z.string().min(1),
    links: z.array(CatalogLinkSchema).readonly(),
    price: CatalogPriceSchema.optional(),
  })
  .readonly();

export type HardwareItem = z.infer<typeof HardwareItemSchema>;

/**
 * Quantity for one seam of `k` shared cells: `perSeamCell * k + offset`,
 * and never less than zero.
 */
const SeamConnectorRuleSchema = z
  .object({
    kind: z.literal("seamConnector"),
    item: HardwareItemSchema,
    perSeamCell: z.number().int().positive(),
    offset: z.number().int(),
  })
  .readonly();

/** One item for each `spacingCells` of perimeter, with a minimum per installation. */
const PerimeterMountRuleSchema = z
  .object({
    kind: z.literal("perimeterMount"),
    item: HardwareItemSchema,
    spacingCells: z.number().int().positive(),
    minimumCount: z.number().int().nonnegative(),
  })
  .readonly();

/** `count` items at each divider wall junction of this shape. */
const WallIntersectionRuleSchema = z
  .object({
    kind: z.literal("wallIntersection"),
    item: HardwareItemSchema,
    junction: z.enum(["L", "T", "X"]),
    count: z.number().int().positive(),
  })
  .readonly();

/** Adjacency-derived hardware as data. `packages/bom` evaluates these rules. */
export const HardwareRuleSchema = z.discriminatedUnion("kind", [
  SeamConnectorRuleSchema,
  PerimeterMountRuleSchema,
  WallIntersectionRuleSchema,
]);

export type HardwareRule = z.infer<typeof HardwareRuleSchema>;
