import React from "react";
import { BOMTotal } from "@storagemaxxing/assembly/BaseTypes";
import styles from "./BOMSummary.module.css";

interface BOMSummaryProps {
  readonly total: BOMTotal;
  readonly itemCount: number;
}

const getSummaryPresentation = (
  total: BOMTotal,
): {
  readonly label: string;
  readonly value: string;
  readonly note: string | undefined;
} => {
  switch (total.kind) {
    case "exact":
      return {
        label: "Total Cost:",
        value: `$${total.amount.toFixed(2)}`,
        note: undefined,
      };
    case "estimated":
      return {
        label: "Total Estimated Cost:",
        value: `~$${total.amount.toFixed(2)} *`,
        note: "* Includes items with estimated prices.",
      };
    case "incomplete": {
      const itemWord = total.unknownItemCount === 1 ? "item has" : "items have";
      const estimatedSuffix = total.hasEstimatedPrices
        ? "; includes estimated prices"
        : "";
      return {
        label: "Known Subtotal:",
        value: `$${total.knownSubtotal.toFixed(2)} *`,
        note: `* Incomplete total: ${total.unknownItemCount} ${itemWord} unknown pricing${estimatedSuffix}.`,
      };
    }
  }
};

export const BOMSummary: React.FC<BOMSummaryProps> = ({ total, itemCount }) => {
  if (itemCount === 0) {
    return null;
  }

  const { label, value, note } = getSummaryPresentation(total);

  return (
    <>
      <div className={styles.summary} data-testid="bom-summary">
        <span className={styles.label}>{label}</span>
        <span className={styles.value} data-testid="bom-total">
          {value}
        </span>
      </div>
      {note !== undefined && <div className={styles.note}>{note}</div>}
    </>
  );
};
