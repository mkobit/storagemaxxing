import { z } from "zod";

/**
 * How certain a dimension is (see `docs/research/catalog-evidence.md`).
 * - `verified`: agrees with a cited upstream source that was read.
 * - `unverified`: claims to describe a real product, with no confirming source.
 * - `illustrative`: an internal model, not an upstream product.
 * - `listing`: copied from the page of a seller. An import gives this.
 * - `measured`: the user measured the object.
 */
export const EvidenceStatusSchema = z.enum([
  "verified",
  "unverified",
  "illustrative",
  "listing",
  "measured",
]);

export type EvidenceStatus = z.infer<typeof EvidenceStatusSchema>;

/** Certainty of the horizontal size and of the height, with the reason. */
export const DimensionEvidenceSchema = z
  .object({
    footprint: EvidenceStatusSchema,
    height: EvidenceStatusSchema,
    note: z.string().min(1).optional(),
  })
  .readonly();

export type DimensionEvidence = z.infer<typeof DimensionEvidenceSchema>;
