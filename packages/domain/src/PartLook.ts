import { z } from "zod";
import { PartColorSchema } from "./Colors";
import { PartIdSchema } from "./Ids";
import type { PlacedPart } from "./PlacedPart";

/** What the user sets for all placed parts of a type. It is never empty. */
export const PartLookSchema = z
  .object({
    label: z.string().min(1).optional(),
    partColor: PartColorSchema.optional(),
  })
  .refine(
    ({ label, partColor }) => label !== undefined || partColor !== undefined,
    { message: "A look has a label or a color" },
  )
  .readonly();

export type PartLook = z.infer<typeof PartLookSchema>;

/** By part ID. The catalog does not change. */
export const PartLooksSchema = z
  .record(PartIdSchema, PartLookSchema)
  .readonly();

export type PartLooks = z.infer<typeof PartLooksSchema>;

/** The look of its type, and each item that the placed part replaces. */
export const placedPartLook = (
  placedPart: PlacedPart,
  partLooks: PartLooks,
): Partial<PartLook> => {
  const { label, partColor } = placedPart;
  return {
    ...(placedPart.kind === "catalog" ? partLooks[placedPart.partId] : {}),
    ...(label === undefined ? {} : { label }),
    ...(partColor === undefined ? {} : { partColor }),
  };
};
