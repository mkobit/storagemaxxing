import { z } from "zod";
import { ConstraintEffectSchema, SurfaceEffectSchema } from "./Effects";
import { EventIdSchema } from "./Ids";
import { ProjectSliceSchema } from "./ProjectSlice";

export const EventDeltaSchema = z
  .object({
    before: ProjectSliceSchema,
    after: ProjectSliceSchema,
  })
  .readonly();

/** Recorded project change carrying `{ before, after }` snapshot-delta and effects. */
export const EventSchema = z
  .object({
    id: EventIdSchema,
    parentId: EventIdSchema.nullable(),
    command: z.string().min(1),
    timestamp: z.string().min(1),
    delta: EventDeltaSchema,
    surfaceEffects: z.array(SurfaceEffectSchema).readonly(),
    constraintEffects: z.array(ConstraintEffectSchema).readonly(),
  })
  .readonly();

export type Event = z.infer<typeof EventSchema>;
