import type { HardwareRule } from "@storagemaxxing/domain/HardwareRule";
import type {
  GridId,
  LayoutGridId,
  PackId,
  PartId,
  SpaceId,
  SystemId,
} from "@storagemaxxing/domain/Ids";

type LayoutGridRef = {
  readonly spaceId: SpaceId;
  readonly spaceName: string;
  readonly layoutGridId: LayoutGridId;
};

/** Why the plates of one base are missing. */
export type BomBaseNotice = LayoutGridRef &
  (
    | { readonly kind: "unknownGrid"; readonly gridId: GridId }
    | { readonly kind: "unknownBase"; readonly partId: PartId }
    | { readonly kind: "baseGridMismatch"; readonly partId: PartId }
  );

export type BomRuleOwner =
  | { readonly ownerKind: "part"; readonly ownerId: PartId }
  | { readonly ownerKind: "system"; readonly ownerId: SystemId };

/** A reason why the list of items is not complete. */
export type BomNotice =
  | BomBaseNotice
  /** The parts of this pack have no limit and no pack item. */
  | { readonly kind: "unknownPack"; readonly packId: PackId }
  /** These placed parts of the scope have no item. */
  | {
      readonly kind: "aboveInventoryCount";
      readonly partId: PartId;
      readonly name: string;
      readonly missing: number;
    }
  | (BomRuleOwner & {
      readonly kind: "ruleNotEvaluated";
      readonly ruleKind: HardwareRule["kind"];
      readonly itemId: PartId;
    })
  | {
      readonly kind: "notCounted";
      readonly feature: "dividers" | "cableRoutes";
      readonly spaceId: SpaceId;
      readonly spaceName: string;
    };
