import { z } from "zod";
import { addUm, type Micrometres, MicrometresSchema } from "./Micrometres";

const NonNegativeUmSchema = MicrometresSchema.refine((v) => v >= 0, {
  message: "Extent must be non-negative",
});

/** Axis-aligned 2D rectangle defined in integer {@link Micrometres}. */
const RectSchema = z
  .object({
    kind: z.literal("rect"),
    x: MicrometresSchema,
    y: MicrometresSchema,
    width: NonNegativeUmSchema,
    height: NonNegativeUmSchema,
  })
  .readonly();

export type Rect = z.infer<typeof RectSchema>;

/**
 * Discriminated union of 2D outlines.
 * Starts with axis-aligned `Rect`; designed to extend with polygons later.
 */
export const OutlineSchema = z.discriminatedUnion("kind", [RectSchema]);

export type Outline = z.infer<typeof OutlineSchema>;

/** Construct a validated axis-aligned {@link Rect}. */
export const createRect = (
  x: Micrometres,
  y: Micrometres,
  width: Micrometres,
  height: Micrometres,
): Rect => RectSchema.parse({ kind: "rect", x, y, width, height });

/** Right edge coordinate (`x + width`). */
export const rectRight = (rect: Rect): Micrometres => addUm(rect.x, rect.width);

/** Bottom edge coordinate (`y + height`). */
export const rectBottom = (rect: Rect): Micrometres =>
  addUm(rect.y, rect.height);

/** Exact area in square micrometres (`µm²`). */
export const rectArea = (rect: Rect): number => rect.width * rect.height;

/** Bounding axis-aligned {@link Rect} of an {@link Outline}. */
export const outlineBounds = (outline: Outline): Rect => outline;

/** Exact area of an {@link Outline} in square micrometres (`µm²`). */
export const outlineArea = (outline: Outline): number => rectArea(outline);
