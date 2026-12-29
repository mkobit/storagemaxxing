import { z } from "zod";
import { outlineArea, OutlineSchema } from "@storagemaxxing/geometry/Outline";
import { ZoneIdSchema } from "./Ids";

/**
 * A named region of a space that can have its own rules. It has no kind: the
 * rules make the difference. It is not a physical object. Zones can be inside
 * zones, and they do not have to cover the space.
 */
export const ZoneSchema = z
  .object({
    id: ZoneIdSchema,
    name: z.string().min(1),
    /** Relative to the space. */
    outline: OutlineSchema,
  })
  .readonly();

export type Zone = z.infer<typeof ZoneSchema>;

/**
 * The inner zone first. A zone inside another zone is smaller. With two equal
 * outlines, the later zone is the inner one.
 */
export const nearestZonesFirst = (zones: readonly Zone[]): readonly Zone[] =>
  zones
    .toReversed()
    .toSorted((a, b) => outlineArea(a.outline) - outlineArea(b.outline));
