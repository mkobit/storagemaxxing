import { z } from "zod";

/** Who made a system, grid, or part, where the facts come from, and on which terms. */
export const AttributionSchema = z
  .object({
    author: z.string().min(1),
    sourceUrl: z.url(),
    /** SPDX identifier, or a `LicenseRef-` name when SPDX has none. */
    license: z.string().min(1),
  })
  .readonly();

export type Attribution = z.infer<typeof AttributionSchema>;
