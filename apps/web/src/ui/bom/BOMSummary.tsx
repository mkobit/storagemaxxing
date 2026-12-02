import React from "react";
import styles from "./BOMSummary.module.css";

interface BOMSummaryProps {
  readonly totalPrice: number;
  readonly isApproximatePrice: boolean;
  readonly itemCount: number;
}

export const BOMSummary: React.FC<BOMSummaryProps> = ({
  totalPrice,
  isApproximatePrice,
  itemCount,
}) => {
  if (itemCount === 0) {
    return null;
  }

  return (
    <>
      <div className={styles.summary}>
        <span className={styles.label}>Total Estimated Cost:</span>
        <span className={styles.value}>
          ${totalPrice.toFixed(2)} {isApproximatePrice ? "*" : ""}
        </span>
      </div>
      {isApproximatePrice && (
        <div className={styles.note}>
          * Contains items with approximate or missing prices (e.g., 3D
          printed).
        </div>
      )}
    </>
  );
};
