import React, { useState } from "react";
import type {
  LayoutResolution,
  ComparableStorageSystem,
} from "@storagemaxxing/store/layoutSelectors";
import { Button } from "../primitives/Button";
import { Panel } from "../primitives/Panel";
import { toCardMetrics, ZERO_CARD_METRICS } from "./toCardMetrics";
import styles from "./StrategyCard.module.css";

type StrategyCardProps = {
  readonly system: ComparableStorageSystem;
  readonly resolution: LayoutResolution;
  readonly isBestUtilization: boolean;
  readonly isBestBinCount: boolean;
  readonly isBestSkuCount: boolean;
  readonly onSelectAndCustomize: () => void;
};

const SYSTEM_LABELS: Readonly<Record<ComparableStorageSystem, string>> = {
  schaller: "Schaller",
  gridfinity: "Gridfinity",
  akromils: "Akro-Mils",
  opengrid: "OpenGrid",
};

export const StrategyCard: React.FC<StrategyCardProps> = ({
  system,
  resolution,
  isBestUtilization,
  isBestBinCount,
  isBestSkuCount,
  onSelectAndCustomize,
}) => {
  const [expanded, setExpanded] = useState(false);

  const metrics =
    resolution.kind === "resolved"
      ? toCardMetrics(resolution.result)
      : ZERO_CARD_METRICS;

  const placedCounts =
    resolution.kind === "resolved"
      ? resolution.result.metrics.placedCounts
      : {};

  return (
    <Panel
      variant="glass"
      padding="md"
      data-testid={`strategy-card-${system}`}
      className={styles.card}
    >
      <h3 className={styles.title}>{SYSTEM_LABELS[system]}</h3>
      <dl className={styles.metrics}>
        <div>
          <dt className={styles.metricLabel}>Utilization</dt>
          <dd
            className={
              isBestUtilization ? styles.metricBest : styles.metricValue
            }
          >
            {metrics.utilizationPct.toFixed(0)}%
          </dd>
        </div>
        <div>
          <dt className={styles.metricLabel}>Bins</dt>
          <dd
            className={isBestBinCount ? styles.metricBest : styles.metricValue}
          >
            {metrics.binCount}
          </dd>
        </div>
        <div>
          <dt className={styles.metricLabel}>Accessories</dt>
          <dd className={styles.metricValue}>{metrics.accessoryCount}</dd>
        </div>
        <div>
          <dt className={styles.metricLabel}>SKUs</dt>
          <dd
            className={isBestSkuCount ? styles.metricBest : styles.metricValue}
          >
            {metrics.skuCount}
          </dd>
        </div>
      </dl>

      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="sm"
          data-testid="view-layout"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "Hide layout" : "View Layout"}
        </Button>
        <Button
          variant="primary"
          size="sm"
          data-testid="select-and-customize"
          onClick={onSelectAndCustomize}
        >
          Select & Customize
        </Button>
      </div>

      {expanded && (
        <ul className={styles.binList}>
          {Object.entries(placedCounts)
            .filter(([, count]) => count > 0)
            .map(([binId, count]) => (
              <li key={binId}>
                {binId} × {count}
              </li>
            ))}
        </ul>
      )}
    </Panel>
  );
};
