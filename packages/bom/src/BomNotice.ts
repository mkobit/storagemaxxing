import type { HardwareRule } from "@storagemaxxing/domain/HardwareRule";
import type {
  GridId,
  GridInstallationId,
  PackId,
  PartId,
  SpaceId,
  SystemId,
} from "@storagemaxxing/domain/Ids";

type InstallationRef = {
  readonly spaceId: SpaceId;
  readonly spaceName: string;
  readonly installationId: GridInstallationId;
};

/** Why the tiles of one installation are missing or incomplete. */
export type BomTileNotice = InstallationRef &
  (
    | { readonly kind: "noTileSelected" }
    | { readonly kind: "unknownGrid"; readonly gridId: GridId }
    | { readonly kind: "unknownTile"; readonly partId: PartId }
    | { readonly kind: "tileGridMismatch"; readonly partId: PartId }
    | { readonly kind: "noWholeCells" }
  );

export type BomRuleOwner =
  | { readonly ownerKind: "part" | "gridTile"; readonly ownerId: PartId }
  | { readonly ownerKind: "system"; readonly ownerId: SystemId };

/** A reason why the list of items is not complete. */
export type BomNotice =
  | BomTileNotice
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
