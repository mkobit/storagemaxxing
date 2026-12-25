import React from "react";
import styles from "./LayoutKey.module.css";

export const LayoutKey: React.FC<{ readonly gridLabel?: string }> = ({
  gridLabel,
}) => (
  <ul className={styles.key} aria-label="Layout key">
    <li className={styles.item}>
      <span aria-hidden="true" className={`${styles.swatch} ${styles.bin}`} />
      Bin
    </li>
    {gridLabel && (
      <li className={styles.item}>
        <span
          aria-hidden="true"
          className={`${styles.swatch} ${styles.grid}`}
        />
        {gridLabel}
      </li>
    )}
    <li className={styles.item}>
      <span
        aria-hidden="true"
        className={`${styles.swatch} ${styles.unfilled}`}
      />
      Unfilled
    </li>
  </ul>
);
