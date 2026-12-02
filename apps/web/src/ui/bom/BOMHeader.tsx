import React from "react";
import { BOM } from "@storagemaxxing/assembly/BaseTypes";
import { ALL_BINS } from "@storagemaxxing/catalog/lookup";
import { Button } from "../primitives/Button";
import { exportBOMToCSV } from "./exportCSV";
import styles from "./BOMHeader.module.css";

interface BOMHeaderProps {
  readonly bom: BOM;
}

export const BOMHeader: React.FC<BOMHeaderProps> = ({ bom }) => {
  const handleDownload = () => {
    const csvContent = exportBOMToCSV(bom, ALL_BINS);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    // eslint-disable-next-line functional/immutable-data -- HTMLAnchorElement is a native mutable browser object; there is no immutable alternative to setting href to trigger a file download
    link.href = url;
    link.setAttribute("download", "storagemaxxing_bom.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.header}>
      <h3 className={styles.title}>Bill of Materials</h3>
      <Button
        variant="secondary"
        size="sm"
        onClick={handleDownload}
        disabled={bom.items.length === 0}
        data-testid="bom-download-csv"
      >
        Download CSV
      </Button>
    </div>
  );
};
