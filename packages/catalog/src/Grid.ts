import { z } from "zod";
import { GridIdSchema } from "@storagemaxxing/domain/Ids";
import { AttributionSchema } from "@storagemaxxing/domain/Attribution";
import {
  NonNegativeLengthSchema,
  PositiveLengthSchema,
} from "@storagemaxxing/domain/CatalogLength";
import { EvidenceStatusSchema } from "@storagemaxxing/domain/Evidence";

/** A repeated square mounting pattern. */
export const GridSchema = z
  .object({
    id: GridIdSchema,
    name: z.string().min(1),
    pitch: PositiveLengthSchema,
    pitchEvidence: EvidenceStatusSchema,
    /**
     * Default clearance for an item without its own catalog entry, such as a
     * custom container. A catalog part uses only its own clearance.
     */
    clearancePerSide: NonNegativeLengthSchema,
    attribution: AttributionSchema,
  })
  .readonly();

export type Grid = z.infer<typeof GridSchema>;
