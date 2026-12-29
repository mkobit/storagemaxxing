import type { CatalogLink } from "@storagemaxxing/domain/CatalogLink";
import type { CatalogPrice } from "@storagemaxxing/domain/CatalogPrice";
import type { DimensionEvidence } from "@storagemaxxing/domain/Evidence";
import type { ParamSpec } from "@storagemaxxing/domain/ParamSpec";
import type { PartColor } from "@storagemaxxing/domain/Colors";
import type { PackId, PartId } from "@storagemaxxing/domain/Ids";
import type { ParamValue } from "@storagemaxxing/domain/PlacedPart";
import type { Micrometres } from "@storagemaxxing/geometry/Micrometres";

/** Body size without clearance. `null` means that the item has no such size. */
export type BomDimensions = {
  readonly width: Micrometres | null;
  readonly depth: Micrometres | null;
  readonly height: Micrometres;
};

/** `kind` is absent when the catalog does not know the parameter. */
export type BomParam = {
  readonly key: string;
  readonly value: ParamValue;
  readonly kind?: ParamSpec["kind"];
};

/** Price of one item. */
export type BomPrice =
  | {
      readonly status: CatalogPrice["status"];
      readonly unitCents: number;
      readonly currency: CatalogPrice["currency"];
    }
  | { readonly status: "unknown" };

export type BomLink =
  | { readonly source: "user"; readonly url: string }
  | {
      readonly source: "catalog";
      readonly url: string;
      readonly label: string;
      readonly kind: CatalogLink["kind"];
    };

type BomItemBase = {
  /** Identifies the item. It is the same in each scope. */
  readonly key: string;
  readonly name: string;
  readonly count: number;
  readonly price: BomPrice;
  readonly link: BomLink | null;
};

/** One catalog part with one set of parameters and one color. */
export type BomPartItem = BomItemBase & {
  readonly kind: "part";
  readonly partId: PartId;
  readonly sku?: string;
  /** All parameters with defaults applied, in key order. */
  readonly params: readonly BomParam[];
  readonly dimensions: BomDimensions;
  readonly partColor?: PartColor;
  readonly evidence: DimensionEvidence;
};

/** A container of the user. `width` is the longer horizontal side. */
export type BomCustomItem = BomItemBase & {
  readonly kind: "custom";
  readonly source: "unspecified";
  readonly dimensions: BomDimensions;
  readonly partColor?: PartColor;
};

/** Plates of one size, for the bases of one type. */
export type BomPlateItem = BomItemBase & {
  readonly kind: "plate";
  readonly partId: PartId;
  readonly sku?: string;
  readonly cells: { readonly long: number; readonly short: number };
  readonly dimensions: BomDimensions;
  readonly evidence: DimensionEvidence;
};

/** Items that a hardware rule adds. */
export type BomHardwareItem = BomItemBase & {
  readonly kind: "hardware";
  readonly partId: PartId;
};

/** A placed part that the catalog cannot describe. */
export type BomUnresolvedItem = BomItemBase & {
  readonly kind: "unresolved";
  readonly reason: "unknownPart" | "invalidParams";
  readonly partId: PartId;
  /** As saved in the placed part. */
  readonly params: readonly BomParam[];
  readonly partColor?: PartColor;
};

/** The pieces of one part in all packs of a pack item. */
export type BomPackContent = {
  readonly partId: PartId;
  readonly name: string;
  readonly count: number;
  /** The placed parts in the scope of the BOM that come from these packs. */
  readonly usedInScope: number;
  /** The pieces that no space of the project uses. */
  readonly unused: number;
};

/**
 * Complete packs of one type. `count` is for the full project in each scope,
 * so do not add the items of two scopes.
 */
export type BomPackItem = BomItemBase & {
  readonly kind: "pack";
  readonly packId: PackId;
  readonly sku?: string;
  readonly contents: readonly BomPackContent[];
};

export type BomItem =
  | BomPackItem
  | BomPartItem
  | BomCustomItem
  | BomPlateItem
  | BomHardwareItem
  | BomUnresolvedItem;
