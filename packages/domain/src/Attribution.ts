import { z } from "zod";
import { PartLinkSchema } from "./PartLinks";

/** Who made a system, grid, or part, where the facts come from, and on which terms. */
export const AttributionSchema = z
  .object({
    author: z.string().min(1),
    /** Absent when the user measured an object and gave no link. */
    sourceUrl: PartLinkSchema.optional(),
    /** SPDX identifier, or a `LicenseRef-` name when SPDX has none. */
    license: z.string().min(1),
  })
  .readonly();

export type Attribution = z.infer<typeof AttributionSchema>;
