import type { DisplayUnit } from "@storagemaxxing/domain/Planning";
import {
  micrometres,
  umToInches,
  umToMm,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import type { Bom } from "./Bom";
import type { BomNotice } from "./BomNotice";
import type { BomParam, BomRow } from "./BomRow";

/** One line of an export. All fields are text, and `""` means no value. */
export type BomExportRow = {
  readonly category: BomRow["kind"] | "notice";
  readonly name: string;
  readonly sku: string;
  readonly partId: string;
  readonly params: string;
  readonly count: string;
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

const priceFields = ({ price, count }: BomRow) =>
  price.status === "unknown"
    ? { priceStatus: price.status }
    : {
        unitPrice: formatMoney(price.unitCents),
        totalPrice: formatMoney(price.unitCents * count),
        currency: price.currency,
        priceStatus: price.status,
      };

const productFields = (row: BomRow, unit: DisplayUnit) => ({
  partId: "partId" in row ? row.partId : "",
  sku: "sku" in row ? (row.sku ?? "") : "",
  params:
    "params" in row
      ? row.params.map((p) => formatParam(p, unit)).join("; ")
      : "",
});

const colorFields = (row: BomRow) =>
  "partColor" in row
    ? {
        color: row.partColor?.color ?? "",
        colorName: row.partColor?.name ?? "",
      }
    : {};

const sizeFields = (row: BomRow, unit: DisplayUnit) =>
  "dimensions" in row
    ? {
        width: formatLength(row.dimensions.width, unit),
        depth: formatLength(row.dimensions.depth, unit),
        height: formatLength(row.dimensions.height, unit),
        unit,
      }
    : {};

const evidenceFields = (row: BomRow) =>
  "evidence" in row
    ? {
        footprintEvidence: row.evidence.footprint,
        heightEvidence: row.evidence.height,
      }
    : {};

const linkFields = ({ link }: BomRow) =>
  link === null ? {} : { linkSource: link.source, link: link.url };

const itemRow = (row: BomRow, unit: DisplayUnit): BomExportRow => ({
  ...EMPTY_ROW,
  category: row.kind,
  name: row.name,
  count: String(row.count),
  ...linkFields(row),
  ...productFields(row, unit),
  ...colorFields(row),
  ...sizeFields(row, unit),
  ...evidenceFields(row),
  ...priceFields(row),
});

const NOT_COUNTED = {
  dividers: "Dividers",
  cableRoutes: "Cable routes",
} as const;

const noticeText = (notice: BomNotice): string => {
  switch (notice.kind) {
    case "noTileSelected":
      return `No tile is selected for a grid on ${notice.surfaceName}`;
    case "unknownGrid":
      return `A grid on ${notice.surfaceName} is not in the catalog`;
    case "unknownTile":
      return `A tile on ${notice.surfaceName} is not in the catalog`;
    case "tileGridMismatch":
      return `A tile on ${notice.surfaceName} is for a different grid`;
    case "noWholeCells":
      return `A grid on ${notice.surfaceName} has a part without a whole cell`;
    case "ruleNotEvaluated":
      return `Hardware is not counted: ${notice.itemId}`;
    case "notCounted":
      return `${NOT_COUNTED[notice.feature]} on ${notice.surfaceName} are not counted`;
  }
};

/** Rows and then notices, with dimensions in the unit of the project. */
export const listBomExportRows = ({
  rows,
  notices,
  displayUnit,
}: Bom): readonly BomExportRow[] => [
  ...rows.map((row) => itemRow(row, displayUnit)),
  ...notices.map((notice) => ({ ...EMPTY_ROW, name: noticeText(notice) })),
];
