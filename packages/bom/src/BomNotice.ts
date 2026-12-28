import type { HardwareRule } from "@storagemaxxing/catalog/HardwareRule";
import type {
  GridId,
  GridInstallationId,
  PartId,
  SurfaceId,
  SystemId,
} from "@storagemaxxing/domain/Ids";

type InstallationRef = {
  readonly surfaceId: SurfaceId;
  readonly surfaceName: string;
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

/** A reason why the rows are not the complete list of items. */
export type BomNotice =
  | BomTileNotice
  | (BomRuleOwner & {
      readonly kind: "ruleNotEvaluated";
      readonly ruleKind: HardwareRule["kind"];
      readonly itemId: PartId;
    })
  | {
      readonly kind: "notCounted";
      readonly feature: "dividers" | "cableRoutes";
      readonly surfaceId: SurfaceId;
      readonly surfaceName: string;
    };
