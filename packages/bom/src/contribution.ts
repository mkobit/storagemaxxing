import type { BomNotice } from "./BomNotice";
import type { BomItem } from "./BomItem";

/** What one placed part or installation adds to a BOM, before the merge. */
export type BomContribution = {
  readonly items: readonly BomItem[];
  readonly notices: readonly BomNotice[];
};
