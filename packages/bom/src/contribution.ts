import type { PlacedPartId } from "@storagemaxxing/domain/Ids";
import type { BomNotice } from "./BomNotice";
import type { BomItem } from "./BomItem";

/** What one placed part or base adds to a BOM, before the merge. */
export type BomContribution = {
  readonly items: readonly BomItem[];
  readonly notices: readonly BomNotice[];
};

/**
 * False for a placed part or a base that a pack or the user supplies, or that
 * is above the inventory count. It has no item of its own, but its rules still
 * apply.
 */
export type IsListed = (part: { readonly id: PlacedPartId }) => boolean;
