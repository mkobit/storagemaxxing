import type { DisplayUnit } from "@storagemaxxing/domain/Planning";
import {
  micrometres,
  umToInches,
  umToMm,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import type { Bom } from "./Bom";
import type { BomNotice, BomTileNotice } from "./BomNotice";
import type { BomPackContent, BomParam, BomItem } from "./BomItem";

/** One line of an export. All fields are text, and `""` means no value. */
export type BomExportRow = {
  readonly category: BomItem["kind"] | "packContent" | "notice";
  readonly name: string;
  readonly sku: string;
  readonly partId: string;
  readonly params: string;
  readonly count: string;
  /** Only for a `packContent` row, as in `BomPackContent`. */
  readonly usedInScope: string;
  readonly unused: string;
  readonly color: string;
  readonly colorName: string;
  readonly width: string;
  readonly depth: string;
  readonly height: string;
  readonly unit: DisplayUnit | "";
  readonly footprintEvidence: string;
  readonly heightEvidence: string;
  readonly unitPrice: string;
  readonly totalPrice: string;
  readonly currency: string;
  readonly priceStatus: string;
  readonly linkSource: string;
  readonly link: string;
};

const EMPTY_ROW: BomExportRow = {
  category: "notice",
  name: "",
  sku: "",
  partId: "",
  params: "",
  count: "",
  usedInScope: "",
  unused: "",
  color: "",
  colorName: "",
  width: "",
  depth: "",
  height: "",
  unit: "",
  footprintEvidence: "",
  heightEvidence: "",
  unitPrice: "",
  totalPrice: "",
  currency: "",
  priceStatus: "",
  linkSource: "",
  link: "",
};

const formatLength = (value: Micrometres | null, unit: DisplayUnit): string => {
  if (value === null) return "";
  return String(
    unit === "mm" ? umToMm(value) : Number(umToInches(value).toFixed(4)),
  );
};

const formatParam = (
  { key, value, kind }: BomParam,
  unit: DisplayUnit,
): string =>
  kind === "length" && typeof value === "number"
    ? `${key}=${formatLength(micrometres(value), unit)}`
    : `${key}=${value}`;

const formatMoney = (cents: number): string => (cents / 100).toFixed(2);

const priceFields = ({ price, count }: BomItem) =>
  price.status === "unknown"
    ? { priceStatus: price.status }
    : {
        unitPrice: formatMoney(price.unitCents),
        totalPrice: formatMoney(price.unitCents * count),
        currency: price.currency,
        priceStatus: price.status,
      };

const productFields = (item: BomItem, unit: DisplayUnit) => ({
  partId: "partId" in item ? item.partId : "",
  sku: "sku" in item ? (item.sku ?? "") : "",
  params:
    "params" in item
      ? item.params.map((p) => formatParam(p, unit)).join("; ")
      : "",
});

const colorFields = (item: BomItem) =>
  "partColor" in item
    ? {
        color: item.partColor?.color ?? "",
        colorName: item.partColor?.name ?? "",
      }
    : {};

const sizeFields = (item: BomItem, unit: DisplayUnit) =>
  "dimensions" in item
    ? {
        width: formatLength(item.dimensions.width, unit),
        depth: formatLength(item.dimensions.depth, unit),
        height: formatLength(item.dimensions.height, unit),
        unit,
      }
    : {};

const evidenceFields = (item: BomItem) =>
  "evidence" in item
    ? {
        footprintEvidence: item.evidence.footprint,
        heightEvidence: item.evidence.height,
      }
    : {};

const linkFields = ({ link }: BomItem) =>
  link === null ? {} : { linkSource: link.source, link: link.url };

const itemRow = (item: BomItem, unit: DisplayUnit): BomExportRow => ({
  ...EMPTY_ROW,
  category: item.kind,
  name: item.name,
  count: String(item.count),
  ...linkFields(item),
  ...productFields(item, unit),
  ...colorFields(item),
  ...sizeFields(item, unit),
  ...evidenceFields(item),
  ...priceFields(item),
});

/** It has no price, because the row of the pack has the full price. */
const contentRow = (content: BomPackContent): BomExportRow => ({
  ...EMPTY_ROW,
  category: "packContent",
  name: content.name,
  partId: content.partId,
  count: String(content.count),
  usedInScope: String(content.usedInScope),
  unused: String(content.unused),
});

const itemRows = (
  item: BomItem,
  unit: DisplayUnit,
): readonly BomExportRow[] => [
  itemRow(item, unit),
  ...(item.kind === "pack" ? item.contents.map(contentRow) : []),
];

const NOT_COUNTED = {
  dividers: "Dividers",
  cableRoutes: "Cable routes",
} as const;

const tileNoticeText = (notice: BomTileNotice): string => {
  switch (notice.kind) {
    case "noTileSelected":
      return `No tile is selected for a grid on ${notice.spaceName}`;
    case "unknownGrid":
      return `A grid on ${notice.spaceName} is not in the catalog`;
    case "unknownTile":
      return `A tile on ${notice.spaceName} is not in the catalog`;
    case "tileGridMismatch":
      return `A tile on ${notice.spaceName} is for a different grid`;
    case "noWholeCells":
      return `A grid on ${notice.spaceName} has a part without a whole cell`;
  }
};

const noticeText = (notice: BomNotice): string => {
  if ("installationId" in notice) return tileNoticeText(notice);
  switch (notice.kind) {
    case "unknownPack":
      return `A pack is not in the catalog: ${notice.packId}`;
    case "aboveInventoryCount":
      return `More are placed than the inventory has: ${notice.missing} x ${notice.name}`;
    case "ruleNotEvaluated":
      return `Hardware is not counted: ${notice.itemId}`;
    case "notCounted":
      return `${NOT_COUNTED[notice.feature]} on ${notice.spaceName} are not counted`;
  }
};

/** Items with the contents of packs, and then notices, with dimensions in the unit of the project. */
export const listBomExportRows = ({
  items,
  notices,
  displayUnit,
}: Bom): readonly BomExportRow[] => [
  ...items.flatMap((item) => itemRows(item, displayUnit)),
  ...notices.map((notice) => ({ ...EMPTY_ROW, name: noticeText(notice) })),
];
