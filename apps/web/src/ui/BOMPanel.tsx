import React, { useMemo } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import { selectPackingResultsBySpace } from "@storagemaxxing/store/layoutSelectors";
import { BOMTable } from "./bom/BOMTable";
import { computeAggregateBom } from "@storagemaxxing/assembly/bom";
import { PackingResult } from "@storagemaxxing/assembly/PackingResult";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { binId } from "@storagemaxxing/catalog/bin";
import { Panel } from "./primitives/Panel";
import styles from "./BOMPanel.module.css";

const lookupBin = (id: string) => findBinById(ALL_BINS, binId(id));

export const BOMPanel: React.FC = () => {
  const spaces = useStore((state) => state.spaces);
  const templatesById = useStore((state) => state.templatesById);
  const solverResultsBySpace = useStore((state) => state.solverResultsBySpace);
  const hoveredBinId = useStore((state) => state.hoveredBinId);
  const selectedBinId = useStore((state) => state.selectedBinId);
  const setHoveredBinId = useStore((state) => state.setHoveredBinId);
  const setSelectedBinId = useStore((state) => state.setSelectedBinId);

  const aggregateBom = useMemo(() => {
    const resolutionsBySpace = selectPackingResultsBySpace({
      spaces,
      templatesById,
      solverResultsBySpace,
    });
    const packingResultsBySpace = Object.entries(resolutionsBySpace).reduce<
      Readonly<Record<string, PackingResult>>
    >(
      (acc, [spaceId, resolution]) =>
        resolution.kind === "resolved"
          ? { ...acc, [spaceId]: resolution.result }
          : acc,
      {},
    );
    return computeAggregateBom(spaces, packingResultsBySpace, lookupBin);
  }, [spaces, templatesById, solverResultsBySpace]);

  return (
    <Panel
      variant="glass"
      padding="md"
      data-testid="bom-panel"
      className={styles.panel}
    >
      <BOMTable
        bom={aggregateBom}
        hoveredBinId={hoveredBinId}
        selectedBinId={selectedBinId}
        onHoverBin={setHoveredBinId}
        onSelectBin={(id) => setSelectedBinId(selectedBinId === id ? null : id)}
      />
    </Panel>
  );
};
