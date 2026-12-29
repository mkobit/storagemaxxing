import { z } from "zod";
import { InventoryItemIdSchema, PackIdSchema, PartIdSchema } from "./Ids";
import { MAX_COUNT } from "./Pack";

/** The type that an inventory item counts. */
export const InventoryTypeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("pack"), packId: PackIdSchema }).readonly(),
  z.object({ kind: z.literal("part"), partId: PartIdSchema }).readonly(),
]);

export type InventoryType = z.infer<typeof InventoryTypeSchema>;

/** `0` is a limit: the project can use none of this type. */
export const InventoryCountSchema = z
  .number()
  .int()
  .nonnegative()
  .max(MAX_COUNT);

/** A number of one pack or part that the project can use. */
export const InventoryItemSchema = z
  .object({
    id: InventoryItemIdSchema,
    type: InventoryTypeSchema,
    count: InventoryCountSchema,
    /** `true`: the user has it. `false`: the user may buy it. */
    owned: z.boolean(),
  })
  .readonly();

export type InventoryItem = z.infer<typeof InventoryItemSchema>;
