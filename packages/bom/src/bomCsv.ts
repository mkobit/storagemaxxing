import type { BomExportRow } from "./bomExport";

const COLUMNS: readonly (readonly [keyof BomExportRow, string])[] = [
  ["category", "Category"],
  ["name", "Name"],
  ["sku", "SKU"],
  ["partId", "Part ID"],
  ["params", "Parameters"],
  ["count", "Count"],
  ["usedInScope", "Used in this list"],
  ["unused", "Unused in the project"],
  ["color", "Color"],
  ["colorName", "Color name"],
  ["width", "Width"],
  ["depth", "Depth"],
  ["height", "Height"],
  ["unit", "Unit"],
  ["footprintEvidence", "Footprint evidence"],
  ["heightEvidence", "Height evidence"],
  ["unitPrice", "Unit price"],
  ["totalPrice", "Total price"],
  ["currency", "Currency"],
  ["priceStatus", "Price status"],
  ["linkSource", "Link source"],
  ["link", "Link"],
];

/**
 * A spreadsheet reads a cell with such a start as a formula. The full-width
 * signs are included because some spreadsheets accept them.
 */
const FORMULA_START = /^(?:[\t\r\n]|\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/;

/** `;` and tab are separators in some locales. */
const NEEDS_QUOTES = /[",;\t\r\n]/;

const formatCell = (value: string): string => {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

const formatLine = (cells: readonly string[]): string =>
  `${cells.map(formatCell).join(",")}\r\n`;

/** RFC 4180 text with a header line. Names and links can be untrusted. */
export const formatBomCsv = (rows: readonly BomExportRow[]): string =>
  [
    COLUMNS.map(([, title]) => title),
    ...rows.map((row) => COLUMNS.map(([key]) => row[key])),
  ]
    .map(formatLine)
    .join("");
