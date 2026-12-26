import { z } from "zod";

/** Branded CSS hex color (`#rgb` or `#rrggbb`). */
export const HexColorSchema = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, {
    message: "Color must be a #rgb or #rrggbb hex value",
  })
  .brand("HexColor");

export type HexColor = z.infer<typeof HexColorSchema>;

/** Drawing-only color assigned uniformly to all parts of the same size. */
export const SizeColorSchema = z
  .object({
    kind: z.literal("size"),
    color: HexColorSchema,
  })
  .readonly();

export type SizeColor = z.infer<typeof SizeColorSchema>;

/** Real object color set by the user and carried into the BOM. */
export const PartColorSchema = z
  .object({
    kind: z.literal("part"),
    color: HexColorSchema,
    name: z.string().min(1).optional(),
  })
  .readonly();

export type PartColor = z.infer<typeof PartColorSchema>;

/** Create a drawing-only {@link SizeColor}. */
export const createSizeColor = (color: string): SizeColor =>
  SizeColorSchema.parse({ kind: "size", color });

/** Create a user-selected {@link PartColor} for BOM reporting. */
export const createPartColor = (color: string, name?: string): PartColor =>
  PartColorSchema.parse(
    name === undefined
      ? { kind: "part", color }
      : { kind: "part", color, name },
  );
