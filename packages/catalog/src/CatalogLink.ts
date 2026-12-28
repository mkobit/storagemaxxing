import { z } from "zod";

/** Default place to buy a part or to generate its model. The user can replace it. */
export const CatalogLinkSchema = z
  .object({
    kind: z.enum(["store", "generator"]),
    label: z.string().min(1),
    url: z.url(),
  })
  .readonly();

export type CatalogLink = z.infer<typeof CatalogLinkSchema>;
