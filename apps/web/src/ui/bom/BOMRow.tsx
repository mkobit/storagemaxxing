import React from "react";
import { BOMItem, BOMItemPrice } from "@storagemaxxing/assembly/BaseTypes";
import { resolveSpecPrice } from "@storagemaxxing/assembly/bom";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { binId } from "@storagemaxxing/catalog/bin";
import styles from "./BOMRow.module.css";

interface BOMRowProps {
  readonly item: BOMItem;
}

interface RowData {
  readonly sku: string;
  readonly name: string;
  readonly price: BOMItemPrice;
  readonly kind: string;
  readonly isAccessory: boolean;
}

const resolveRowData = (item: BOMItem): RowData => {
  const spec = findBinById(ALL_BINS, binId(item.binId));
  if (!spec) {
    return {
      sku: item.binId,
      name: "Unknown Item",
      price: item.price,
      kind: "unknown",
      isAccessory: false,
    };
  }

  return {
    sku: spec.sku,
    name: spec.name,
    price: resolveSpecPrice(spec, item.quantity),
    kind: spec.kind,
    isAccessory: spec.kind === "accessory",
  };
};

const formatUnitPrice = (price: BOMItemPrice): string => {
  switch (price.kind) {
    case "exact":
      return `$${price.unitPrice.toFixed(2)}`;
    case "estimated":
      return `~$${price.unitPrice.toFixed(2)}`;
    case "unknown":
      return "Unknown";
  }
};

const formatLineTotal = (price: BOMItemPrice): string => {
  switch (price.kind) {
    case "exact":
      return `$${price.lineTotal.toFixed(2)}`;
    case "estimated":
      return `~$${price.lineTotal.toFixed(2)}`;
    case "unknown":
      return "Unknown";
  }
};

export const BOMRow: React.FC<BOMRowProps> = ({ item }) => {
  const data = resolveRowData(item);

  return (
    <tr
      key={item.binId}
      className={styles.row}
      data-testid={`bom-row-${item.binId}`}
      data-item-kind={data.kind}
    >
      <td className={styles.cell}>{data.sku}</td>
      <td className={styles.cell}>
        <div className={styles.nameCell}>
          <span>{data.name}</span>
          {data.isAccessory && (
            <span
              data-testid="accessory-badge"
              className={styles.accessoryBadge}
            >
              Accessory
            </span>
          )}
        </div>
      </td>
      <td className={`${styles.cell} ${styles.cellNumeric}`}>
        {item.quantity}
      </td>
      <td className={`${styles.cell} ${styles.cellNumeric}`}>
        {formatUnitPrice(data.price)}
      </td>
      <td className={`${styles.cell} ${styles.cellNumeric}`}>
        {formatLineTotal(data.price)}
      </td>
    </tr>
  );
};
