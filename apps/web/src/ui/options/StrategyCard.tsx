import React, { useId, useState } from "react";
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
import { findGridPitch } from "@storagemaxxing/catalog/gridPitch";
import type { SpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { formatBinSize, type MarkRect } from "../layoutMarks";
import styles from "./StrategyCard.module.css";

type StrategyCardProps = {
  readonly system: ComparableStorageSystem;
  readonly resolution: LayoutResolution;
  readonly template?: SpaceTemplate | null;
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
  readonly size: string;
};

type LayoutPreviewData = {
  readonly viewBox: string;
  readonly aspectRatio: string;
  readonly area: MarkRect;
  readonly pitch: number | undefined;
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
      size: formatBinSize(spec),
    },
  ];
};

const buildLayoutPreview = (
  template: SpaceTemplate | null,
  placedBins: readonly PlacedBin[],
): LayoutPreviewData | null => {
  const rects = placedBins.flatMap(toPlacedRect);
  if (rects.length === 0) return null;

  const bounds = computeLayoutBounds(template, placedBins, lookupBin);
  if (bounds.dimensions.w <= 0 || bounds.dimensions.l <= 0) return null;

  const padding = Math.max(bounds.dimensions.w, bounds.dimensions.l) * 0.04;
  const width = bounds.dimensions.w + padding * 2;
  const length = bounds.dimensions.l + padding * 2;
  const system = lookupBin(placedBins[0].binId)?.system;
  return {
    viewBox: `${bounds.origin[0] - padding} ${bounds.origin[1] - padding} ${width} ${length}`,
    aspectRatio: `${width} / ${length}`,
    area: {
      x: bounds.origin[0],
      y: bounds.origin[1],
      w: bounds.dimensions.w,
      l: bounds.dimensions.l,
    },
    pitch: findGridPitch(system),
    rects,
  };
};

const PreviewPatterns: React.FC<{
  readonly id: string;
  readonly preview: LayoutPreviewData;
}> = ({ id, preview: { area, pitch } }) => {
  // Pattern strokes scale with the drawing, so they are relative to its size.
  const unit = Math.max(area.w, area.l) / 200;
  return (
    <defs>
      <pattern
        id={`${id}-unfilled`}
        width={unit * 5}
        height={unit * 5}
        patternUnits="userSpaceOnUse"
      >
        <circle cx={unit} cy={unit} r={unit} className={styles.previewDot} />
      </pattern>
      {pitch !== undefined && (
        <pattern
          id={`${id}-grid`}
          x={area.x}
          y={area.y}
          width={pitch}
          height={pitch}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${pitch} 0 H 0 V ${pitch}`}
            className={styles.previewGrid}
            strokeWidth={unit}
            strokeDasharray={`${unit * 2} ${unit * 3}`}
          />
        </pattern>
      )}
    </defs>
  );
};

const StrategyLayoutPreview: React.FC<{
  readonly system: ComparableStorageSystem;
  readonly preview: LayoutPreviewData;
}> = ({ system, preview }) => {
  const id = useId();
  const { area } = preview;
  const areaProps = { x: area.x, y: area.y, width: area.w, height: area.l };
  return (
    <svg
      role="img"
      aria-label={`${SYSTEM_LABELS[system]} layout preview`}
      data-testid="strategy-layout-preview"
      className={styles.preview}
      style={{ aspectRatio: preview.aspectRatio }}
      viewBox={preview.viewBox}
      preserveAspectRatio="xMidYMid meet"
    >
      <PreviewPatterns id={id} preview={preview} />
      <rect {...areaProps} fill={`url(#${id}-unfilled)`} />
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
        >
          <title>{rect.size}</title>
        </rect>
      ))}
      {preview.pitch !== undefined && (
        <rect {...areaProps} fill={`url(#${id}-grid)`} />
      )}
    </svg>
  );
};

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

const resolveCardData = (
  resolution: LayoutResolution,
  template: SpaceTemplate | null | undefined,
): CardData => {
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
    preview: buildLayoutPreview(template ?? null, resolution.result.placedBins),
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
  template,
  isBestUtilization,
  isBestBinCount,
  isBestSkuCount,
  onSelectAndCustomize,
}) => {
  const [expanded, setExpanded] = useState(false);
  const titleId = useId();
  const { metrics, placedCounts, preview } = resolveCardData(
    resolution,
    template,
  );
  const costLabel = resolveCostLabel(metrics, placedCounts);

  return (
    <Panel
      variant="glass"
      padding="md"
      role="group"
      aria-labelledby={titleId}
      data-testid={`strategy-card-${system}`}
      className={styles.card}
    >
      <h3 id={titleId} className={styles.title}>
        {SYSTEM_LABELS[system]}
      </h3>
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
