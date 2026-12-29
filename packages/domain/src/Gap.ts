import { z } from "zod";
import { OutlineSchema } from "@storagemaxxing/geometry/Outline";

/**
 * Strict precedence order for overlapping empty-region classifications:
 * `reserved > clearance > free > off-grid > too-small`.
 */
export const GAP_REASON_PRECEDENCE = [
  "reserved",
  "clearance",
  "free",
  "off-grid",
  "too-small",
] as const;

export const GapReasonSchema = z.enum(GAP_REASON_PRECEDENCE);

export type GapReason = z.infer<typeof GapReasonSchema>;

/** Unoccupied region of a space, paired with its single resolved {@link GapReason}. */
export const GapSchema = z
  .object({
    reason: GapReasonSchema,
    outline: OutlineSchema,
  })
  .readonly();

export type Gap = z.infer<typeof GapSchema>;

/** Lower rank means higher precedence (`reserved = 0` .. `too-small = 4`). */
export const gapReasonRank = (reason: GapReason): number =>
  GAP_REASON_PRECEDENCE.indexOf(reason);

/** Resolve the single winning gap reason according to strict precedence. */
export const resolveGapPrecedence = (
  reasons: readonly GapReason[],
): GapReason =>
  reasons.reduce<GapReason>(
    (best, candidate) =>
      gapReasonRank(candidate) < gapReasonRank(best) ? candidate : best,
    "too-small",
  );

/** True when a gap reason represents wasted space (`off-grid` or `too-small`). */
export const isWastedGap = (reason: GapReason): boolean =>
  reason === "off-grid" || reason === "too-small";
