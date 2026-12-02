import React from "react";
import { BOMItem } from "@storagemaxxing/assembly/BaseTypes";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { binId } from "@storagemaxxing/catalog/bin";
import styles from "./BOMRow.module.css";

interface BOMRowProps {
  readonly item: BOMItem;
}

interface RowData {
  readonly sku: string;
  readonly name: string;
  readonly price: number;
  readonly total: number;
  readonly kind: string;
  readonly isAccessory: boolean;
}

const resolveRowData = (item: BOMItem): RowData => {
  const spec = findBinById(ALL_BINS, binId(item.binId));
  if (!spec) {
    return {
      sku: item.binId,
      name: "Unknown Item",
      price: 0,
      total: 0,
      kind: "unknown",
      isAccessory: false,
    };
  }

  const price = spec.price ?? 0;
  return {
    sku: spec.sku,
    name: spec.name,
    price,
    total: price * item.quantity,
    kind: spec.kind,
    isAccessory: spec.kind === "accessory",
  };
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
        ${data.price.toFixed(2)}
      </td>
      <td className={`${styles.cell} ${styles.cellNumeric}`}>
        ${data.total.toFixed(2)}
      </td>
    </tr>
  );
};
