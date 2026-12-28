import { z } from "zod";
import { GridIdSchema, SystemIdSchema } from "@storagemaxxing/domain/Ids";
import { AttributionSchema } from "./Attribution";
import { CatalogLinkSchema } from "./CatalogLink";
import { HardwareRuleSchema } from "./HardwareRule";

/** A family of parts that work together. It mounts on zero or more grids. */
export const SystemSchema = z
  .object({
    id: SystemIdSchema,
    name: z.string().min(1),
    attribution: AttributionSchema,
    gridIds: z.array(GridIdSchema).readonly(),
    hardware: z.array(HardwareRuleSchema).readonly(),
    links: z.array(CatalogLinkSchema).readonly(),
  })
  .readonly();

export type System = z.infer<typeof SystemSchema>;
