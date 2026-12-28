import type { BomNotice } from "./BomNotice";
import type { BomRow } from "./BomRow";

/** What one placement or installation adds to a BOM, before the merge. */
export type BomContribution = {
  readonly rows: readonly BomRow[];
  readonly notices: readonly BomNotice[];
};
