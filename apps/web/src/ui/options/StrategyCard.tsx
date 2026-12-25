import React, { useState } from "react";
import type {
  LayoutResolution,
  ComparableStorageSystem,
  EmptyStrategyReason,
} from "@storagemaxxing/store/layoutSelectors";
import { computeBom } from "@storagemaxxing/assembly/bom";
import type { PlacedBin } from "@storagemaxxing/assembly/PlacedBin";
import { binId, type BinSpec } from "@storagemaxxing/catalog/bin";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { Button } from "../primitives/Button";
import { Panel } from "../primitives/Panel";
import { computeLayoutBounds } from "../viewportFit";
import { toCardMetrics, toCostLabel, ZERO_CARD_METRICS } from "./toCardMetrics";
import styles from "./StrategyCard.module.css";

type StrategyCardProps = {
  readonly system: ComparableStorageSystem;
  readonly resolution: LayoutResolution;
  readonly emptyReason?: EmptyStrategyReason;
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

const lookupBin = (id: string): BinSpec | undefined =>
  findBinById(ALL_BINS, binId(id));

const formatInches = (value: number): string =>
  `${Number(value.toFixed(2))} in`;

const describeEmptyReason = (reason: EmptyStrategyReason): string => {
  switch (reason.kind) {
    case "no-compatible-bins":
      return "No bins of this system can be installed in this space.";
    case "too-tall":
      return `All bins are too tall. The shortest is ${formatInches(reason.shortestBinHeight)} and the space is ${formatInches(reason.spaceHeight)} high.`;
    case "too-large":
      return "No bin fits the width and depth of this space.";
  }
};

type PlacedRect = {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly l: number;
  readonly isAccessory: boolean;
};

type LayoutPreviewData = {
  readonly viewBox: string;
  readonly rects: readonly PlacedRect[];
};

const toPlacedRect = (
  placed: PlacedBin,
  index: number,
): readonly PlacedRect[] => {
  const spec = lookupBin(placed.binId);
  if (
    !spec ||
    !Number.isFinite(placed.origin[0]) ||
    !Number.isFinite(placed.origin[2]) ||
    spec.nominal.w <= 0 ||
    spec.nominal.l <= 0
  ) {
    return [];
  }
  return [
    {
      key: `${placed.binId}-${index}`,
      x: placed.origin[0],
      y: placed.origin[2],
      w: spec.nominal.w,
      l: spec.nominal.l,
      isAccessory: spec.kind === "accessory",
    },
  ];
};

const buildLayoutPreview = (
  placedBins: readonly PlacedBin[],
): LayoutPreviewData | null => {
  const rects = placedBins.flatMap(toPlacedRect);
  if (rects.length === 0) return null;

  const bounds = computeLayoutBounds(null, placedBins, lookupBin);
  if (bounds.dimensions.w <= 0 || bounds.dimensions.l <= 0) return null;

  const padding = Math.max(bounds.dimensions.w, bounds.dimensions.l) * 0.04;
  return {
    viewBox: `${bounds.origin[0] - padding} ${bounds.origin[1] - padding} ${bounds.dimensions.w + padding * 2} ${bounds.dimensions.l + padding * 2}`,
    rects,
  };
};

const StrategyLayoutPreview: React.FC<{
  readonly system: ComparableStorageSystem;
  readonly preview: LayoutPreviewData;
}> = ({ system, preview }) => (
  <svg
    role="img"
    aria-label={`${SYSTEM_LABELS[system]} layout preview`}
    data-testid="strategy-layout-preview"
    className={styles.preview}
    viewBox={preview.viewBox}
    preserveAspectRatio="xMidYMid meet"
  >
    {preview.rects.map((rect) => (
      <rect
        key={rect.key}
        x={rect.x}
        y={rect.y}
        width={rect.w}
        height={rect.l}
        className={
          rect.isAccessory ? styles.previewAccessory : styles.previewBin
        }
        vectorEffect="non-scaling-stroke"
        strokeDasharray={rect.isAccessory ? "3 2" : undefined}
      />
    ))}
  </svg>
);

const StrategyBinList: React.FC<{
  readonly placedCounts: Readonly<Record<string, number>>;
}> = ({ placedCounts }) => (
  <ul className={styles.binList}>
    {Object.entries(placedCounts)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => (
        <li key={id}>
          {lookupBin(id)?.name ?? id} × {count}
        </li>
      ))}
  </ul>
);

type CardData = {
  readonly metrics: ReturnType<typeof toCardMetrics>;
  readonly placedCounts: Readonly<Record<string, number>>;
  readonly preview: LayoutPreviewData | null;
};

const resolveCardData = (resolution: LayoutResolution): CardData => {
  if (resolution.kind !== "resolved") {
    return {
      metrics: ZERO_CARD_METRICS,
      placedCounts: {},
      preview: null,
    };
  }
  return {
    metrics: toCardMetrics(resolution.result),
    placedCounts: resolution.result.metrics.placedCounts,
    preview: buildLayoutPreview(resolution.result.placedBins),
  };
};

const resolveCostLabel = (
  metrics: CardData["metrics"],
  placedCounts: CardData["placedCounts"],
): string =>
  metrics.binCount + metrics.accessoryCount === 0
    ? "None"
    : toCostLabel(computeBom(placedCounts, lookupBin).total);

export const StrategyCard: React.FC<StrategyCardProps> = ({
  system,
  resolution,
  emptyReason,
  isBestUtilization,
  isBestBinCount,
  isBestSkuCount,
  onSelectAndCustomize,
}) => {
  const [expanded, setExpanded] = useState(false);
  const { metrics, placedCounts, preview } = resolveCardData(resolution);
  const costLabel = resolveCostLabel(metrics, placedCounts);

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
          <dt className={styles.metricLabel}>Cost</dt>
          <dd className={styles.metricValue}>{costLabel}</dd>
        </div>
        <div>
          <dt className={styles.metricLabel}>Fill</dt>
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

      {emptyReason && (
        <p className={styles.emptyReason}>{describeEmptyReason(emptyReason)}</p>
      )}

      {preview && <StrategyLayoutPreview system={system} preview={preview} />}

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

      {expanded && <StrategyBinList placedCounts={placedCounts} />}
    </Panel>
  );
};
