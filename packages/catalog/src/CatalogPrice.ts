import { z } from "zod";

/** Price of one item in integer cents. An item with no price has an unknown price. */
export const CatalogPriceSchema = z
  .object({
    amountCents: z.number().int().positive(),
    currency: z.literal("USD"),
    status: z.enum(["known", "estimated"]),
  })
  .readonly();

export type CatalogPrice = z.infer<typeof CatalogPriceSchema>;
