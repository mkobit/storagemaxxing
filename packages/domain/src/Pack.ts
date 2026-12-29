import { z } from "zod";
import { CatalogLinkSchema } from "./CatalogLink";
import { CatalogPriceSchema } from "./CatalogPrice";
import { PackIdSchema, PartIdSchema } from "./Ids";

/** Largest count in a pack or an inventory item. It keeps each sum exact. */
export const MAX_COUNT = 10_000;

const PackContentSchema = z
  .object({
    partId: PartIdSchema,
    count: z.number().int().positive().max(MAX_COUNT),
  })
  .readonly();

/** A product that contains a fixed number of one or more parts of its system. */
export const PackSchema = z
  .object({
    id: PackIdSchema,
    name: z.string().min(1),
    sku: z.string().min(1).optional(),
    /** One entry for each part. */
    contents: z
      .array(PackContentSchema)
      .min(1)
      .refine(
        (contents) =>
          new Set(contents.map((item) => item.partId)).size === contents.length,
        { message: "A pack names each part one time" },
      )
      .readonly(),
    links: z.array(CatalogLinkSchema).readonly(),
    /** Price of one complete pack. */
    price: CatalogPriceSchema.optional(),
  })
  .readonly();

export type Pack = z.infer<typeof PackSchema>;
