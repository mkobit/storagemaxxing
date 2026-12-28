import type { CatalogLink } from "@storagemaxxing/catalog/CatalogLink";
import type { CatalogPrice } from "@storagemaxxing/catalog/CatalogPrice";
import type { DimensionEvidence } from "@storagemaxxing/catalog/Evidence";
import type { ParamSpec } from "@storagemaxxing/catalog/ParamSpec";
import type { PartColor } from "@storagemaxxing/domain/Colors";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { ParamValue } from "@storagemaxxing/domain/Placement";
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

type BomRowBase = {
  /** Identifies the item. It is the same in each scope. */
  readonly key: string;
  readonly name: string;
  readonly count: number;
  readonly price: BomPrice;
  readonly link: BomLink | null;
};

/** One catalog part with one set of parameters and one color. */
export type BomPartRow = BomRowBase & {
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
export type BomCustomRow = BomRowBase & {
  readonly kind: "custom";
  readonly source: "unspecified";
  readonly dimensions: BomDimensions;
  readonly partColor?: PartColor;
};

/** Grid tiles of one size. */
export type BomGridTileRow = BomRowBase & {
  readonly kind: "gridTile";
  readonly partId: PartId;
  readonly sku?: string;
  readonly cells: { readonly long: number; readonly short: number };
  readonly dimensions: BomDimensions;
  readonly evidence: DimensionEvidence;
};

/** Items that a hardware rule adds. */
export type BomHardwareRow = BomRowBase & {
  readonly kind: "hardware";
  readonly partId: PartId;
};

/** A placement that the catalog cannot describe. */
export type BomUnresolvedRow = BomRowBase & {
  readonly kind: "unresolved";
  readonly reason: "unknownPart" | "invalidParams";
  readonly partId: PartId;
  /** As saved in the placement. */
  readonly params: readonly BomParam[];
  readonly partColor?: PartColor;
};

export type BomRow =
  | BomPartRow
  | BomCustomRow
  | BomGridTileRow
  | BomHardwareRow
  | BomUnresolvedRow;
