import React from "react";
import { BOM } from "@storagemaxxing/assembly/BaseTypes";
import { BOMHeader } from "./BOMHeader";
import { BOMRow } from "./BOMRow";
import { BOMSummary } from "./BOMSummary";
import styles from "./BOMTable.module.css";

interface BOMTableProps {
  readonly bom: BOM;
}

export const BOMTable: React.FC<BOMTableProps> = ({ bom }) => {
  return (
    <div className={styles.container}>
      <BOMHeader bom={bom} />

      <div
        data-testid="bom-table-scroll"
        role="region"
        aria-label="Bill of materials"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable BOM table container must be keyboard focusable for WCAG 2.1.1
        tabIndex={0}
        className={styles.scrollRegion}
      >
        <table className={styles.table}>
          <thead className={styles.thead}>
            <tr>
              <th className={styles.th}>SKU</th>
              <th className={styles.th}>Name</th>
              <th className={`${styles.th} ${styles.thNumeric}`}>Quantity</th>
              <th className={`${styles.th} ${styles.thNumeric}`}>Unit Price</th>
              <th className={`${styles.th} ${styles.thNumeric}`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {bom.items.map((item) => (
              <BOMRow key={item.binId} item={item} />
            ))}
            {bom.items.length === 0 && (
              <tr>
                <td colSpan={5} className={styles.emptyCell}>
                  No items in BOM. Add and pack spaces to see materials.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <BOMSummary
        totalPrice={bom.totalPrice}
        isApproximatePrice={bom.isApproximatePrice}
        itemCount={bom.items.length}
      />
    </div>
  );
};
