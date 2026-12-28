import { z } from "zod";
import { PartIdSchema, SystemIdSchema } from "@storagemaxxing/domain/Ids";
import { AttributionSchema } from "./Attribution";
import { NonNegativeLengthSchema } from "./CatalogLength";
import { CatalogLinkSchema } from "./CatalogLink";
import { CatalogPriceSchema } from "./CatalogPrice";
import { DimensionEvidenceSchema } from "./Evidence";
import { HardwareRuleSchema } from "./HardwareRule";
import { ParamSpecsSchema } from "./ParamSpec";

/** Fields of each catalog item that the user can buy, print, or cut. */
export const catalogEntryShape = {
  id: PartIdSchema,
  systemId: SystemIdSchema,
  name: z.string().min(1),
  sku: z.string().min(1).optional(),
  attribution: AttributionSchema,
  evidence: DimensionEvidenceSchema,
  clearancePerSide: NonNegativeLengthSchema,
  params: ParamSpecsSchema,
  hardware: z.array(HardwareRuleSchema).readonly(),
  links: z.array(CatalogLinkSchema).readonly(),
  price: CatalogPriceSchema.optional(),
};
