import React, { useMemo } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import {
  explainEmptyStrategy,
  selectOptionsModeStrategies,
  ComparableStorageSystem,
  LayoutResolution,
} from "@storagemaxxing/store/layoutSelectors";
import { Panel } from "../primitives/Panel";
import { LayoutKey } from "../LayoutKey";
import { StrategyCard } from "./StrategyCard";
import {
  toCardMetrics,
  ZERO_CARD_METRICS,
  type StrategyCardMetrics,
} from "./toCardMetrics";
import styles from "./OptionsPanel.module.css";

const SYSTEMS: readonly ComparableStorageSystem[] = [
  "schaller",
  "gridfinity",
  "akromils",
  "opengrid",
];

const toCardMetricsOrZero = (
  resolution: LayoutResolution,
): StrategyCardMetrics =>
  resolution.kind === "resolved"
    ? toCardMetrics(resolution.result)
    : ZERO_CARD_METRICS;

type OptionsPanelProps = {
  readonly onStrategyApplied?: () => void;
};

export const OptionsPanel: React.FC<OptionsPanelProps> = ({
  onStrategyApplied,
}) => {
  const activeSpace = useStore((state) =>
    state.spaces.find((s) => s.id === state.activeSpaceId),
  );
  const templatesById = useStore((state) => state.templatesById);
  const applySpaceStrategy = useStore((state) => state.applySpaceStrategy);

  const activeTemplate = activeSpace
    ? templatesById[activeSpace.templateId]
    : undefined;

  const strategies = useMemo(
    () =>
      activeTemplate ? selectOptionsModeStrategies(activeTemplate) : undefined,
    [activeTemplate],
  );

  if (!activeSpace || !strategies) {
    return (
      <Panel
        variant="glass"
        padding="md"
        data-testid="options-panel"
        className={styles.emptyPanel}
      >
        No active space selected
      </Panel>
    );
  }

  const cardMetricsBySystem: Readonly<
    Record<ComparableStorageSystem, ReturnType<typeof toCardMetrics>>
  > = {
    schaller: toCardMetricsOrZero(strategies.schaller),
    gridfinity: toCardMetricsOrZero(strategies.gridfinity),
    akromils: toCardMetricsOrZero(strategies.akromils),
    opengrid: toCardMetricsOrZero(strategies.opengrid),
  };
  const allMetrics = SYSTEMS.map((system) => cardMetricsBySystem[system]);
  const bestUtilization = Math.max(...allMetrics.map((m) => m.utilizationPct));
  const bestBinCount = Math.max(...allMetrics.map((m) => m.binCount));
  const bestSkuCount = Math.max(...allMetrics.map((m) => m.skuCount));

  return (
    <div data-testid="options-panel" className={styles.grid}>
      <div className={styles.key}>
        <LayoutKey gridLabel="Grid" />
      </div>
      {SYSTEMS.map((system) => (
        <StrategyCard
          key={system}
          system={system}
          template={activeTemplate}
          resolution={strategies[system]}
          emptyReason={
            activeTemplate && cardMetricsBySystem[system].binCount === 0
              ? explainEmptyStrategy(activeTemplate, system)
              : undefined
          }
          isBestUtilization={
            cardMetricsBySystem[system].utilizationPct === bestUtilization
          }
          isBestBinCount={cardMetricsBySystem[system].binCount === bestBinCount}
          isBestSkuCount={cardMetricsBySystem[system].skuCount === bestSkuCount}
          onSelectAndCustomize={() => {
            applySpaceStrategy(activeSpace.id, system);
            onStrategyApplied?.();
          }}
        />
      ))}
    </div>
  );
};
