import { BOM, BOMItem, BOMItemPrice } from "@storagemaxxing/assembly/BaseTypes";
import { resolveSpecPrice } from "@storagemaxxing/assembly/bom";
import { BinSpec, binId } from "@storagemaxxing/catalog/bin";

const getSpecField = <K extends keyof BinSpec>(
  spec: BinSpec | undefined,
  field: K,
  fallback: string,
): string => {
  return spec?.[field] ? String(spec[field]) : fallback;
};

const sanitizeCSVField = (value: string): string => {
  const formulaChars = ["=", "+", "-", "@"];
  if (formulaChars.some((char) => value.startsWith(char))) {
    return `'${value}`;
  }
  return value;
};

const formatPriceFields = (
  price: BOMItemPrice,
): readonly [unitPrice: string, lineTotal: string] => {
  switch (price.kind) {
    case "exact":
      return [price.unitPrice.toFixed(2), price.lineTotal.toFixed(2)];
    case "estimated":
      return [
        `~${price.unitPrice.toFixed(2)}`,
        `~${price.lineTotal.toFixed(2)}`,
      ];
    case "unknown":
      return ["Unknown", "Unknown"];
  }
};

const formatRow = (item: BOMItem, spec: BinSpec | undefined): string => {
  const sku = sanitizeCSVField(getSpecField(spec, "sku", item.binId));
  const rawName = sanitizeCSVField(getSpecField(spec, "name", "Unknown"));
  const name = `"${rawName.replace(/"/g, '""')}"`;
  const quantity = item.quantity;
  const price = resolveSpecPrice(spec, quantity);
  const [unitPrice, total] = formatPriceFields(price);
  const system = sanitizeCSVField(getSpecField(spec, "system", "unknown"));
  const source = sanitizeCSVField(
    getSpecField(spec, "catalogSource", "unknown"),
  );

  return [sku, name, quantity, unitPrice, total, system, source].join(",");
};

export const exportBOMToCSV = (
  bom: BOM,
  catalog: ReadonlyArray<BinSpec>,
): string => {
  const header = [
    "SKU",
    "Name",
    "Quantity",
    "Unit Price",
    "Total Price",
    "System",
    "Source",
  ].join(",");

  const rows = bom.items.map((item) => {
    const parsedId = binId(item.binId);
    const spec = catalog.find((b) => b.id === parsedId);
    return formatRow(item, spec);
  });

  return [header, ...rows].join("\n");
};
