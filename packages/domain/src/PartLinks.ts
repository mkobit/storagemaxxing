import { z } from "zod";
import { PartIdSchema } from "./Ids";

/**
 * An absolute `http` or `https` URL. Links can come from an untrusted share
 * link and the UI renders them, so no other scheme is permitted.
 */
export const PartLinkSchema = z
  .url({ protocol: /^https?$/ })
  .refine((url) => /^https?:\/\//i.test(url), {
    message: "Link must start with http:// or https://",
  });

export const PartLinksSchema = z
  .record(PartIdSchema, PartLinkSchema)
  .readonly();

export type PartLinks = z.infer<typeof PartLinksSchema>;
