import React, { useState } from "react";
import { useStore } from "@storagemaxxing/store/useStore";
import { ConstraintRow } from "./constraints/ConstraintRow";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { binId, type BinSpec } from "@storagemaxxing/catalog/bin";
import { BinSpecIdSchema } from "@storagemaxxing/assembly/BaseTypes";
import {
  SpaceConstraint,
  createSpaceConstraint,
} from "@storagemaxxing/assembly/SpaceConstraint";
import { binColorForIndex } from "./binColorPalette";
import { isBinInstallationAllowed } from "@storagemaxxing/store/layoutSelectors";
import { Button } from "./primitives/Button";
import { Field } from "./primitives/Field";
import { Input } from "./primitives/Input";
import { Panel } from "./primitives/Panel";
import styles from "./ConstraintEditorPanel.module.css";

const getCatalogItemTitle = (
  item: BinSpec,
  installationAllowed: boolean,
): string => {
  if (installationAllowed) {
    return item.name;
  }
  return item.installation?.type === "rail"
    ? "requires a mounting rail — not allowed for this space"
    : "requires drilling — not allowed for this space";
};

export const ConstraintEditorPanel: React.FC = () => {
  const activeSpace = useStore((state) =>
    state.spaces.find((s) => s.id === state.activeSpaceId),
  );
  const templatesById = useStore((state) => state.templatesById);

  const updateConstraintForSpace = useStore(
    (state) => state.updateConstraintForSpace,
  );
  const removeConstraintForSpace = useStore(
    (state) => state.removeConstraintForSpace,
  );
  const setSpaceDrillable = useStore((state) => state.setSpaceDrillable);
  const setSpaceRailPresent = useStore((state) => state.setSpaceRailPresent);
  const setSpaceMaxWeightLbs = useStore((state) => state.setSpaceMaxWeightLbs);

  const [searchQuery, setSearchQuery] = useState("");

  if (!activeSpace) {
    return (
      <Panel
        variant="glass"
        padding="md"
        data-testid="constraint-editor-panel"
        className={styles.emptyPanel}
      >
        No active space selected
      </Panel>
    );
  }

  const constraints = Object.values(activeSpace.constraints);
  const activeTemplate = templatesById[activeSpace.templateId];
  const installationConstraints = activeTemplate?.installationConstraints ?? [];
  const drillable = !installationConstraints.some((c) => c.type === "noDrill");
  const railPresent = installationConstraints.some(
    (c) => c.type === "railPresent",
  );
  const maxWeightConstraint = installationConstraints.find(
    (c) => c.type === "maxWeightLbs",
  );
  const maxWeightLbsValue = maxWeightConstraint?.value;

  const detectedSystem = (() => {
    if (activeSpace.system) return activeSpace.system;
    if (constraints.length > 0) {
      const binDef = findBinById(ALL_BINS, binId(constraints[0].binId));
      if (binDef) return binDef.system;
    }
    if (
      activeSpace.templateId.toLowerCase().includes("akromils") ||
      activeSpace.name.toLowerCase().includes("akromils")
    ) {
      return "akromils";
    }
    if (
      activeSpace.templateId.toLowerCase().includes("schaller") ||
      activeSpace.name.toLowerCase().includes("schaller")
    ) {
      return "schaller";
    }
    return "gridfinity";
  })();

  const compatibleItems = ALL_BINS.filter(
    (item) => item.system === detectedSystem,
  );
  const compatibleBins = compatibleItems.filter((item) => item.kind === "bin");
  const compatibleAccessories = compatibleItems.filter(
    (item) => item.kind === "accessory",
  );

  const filteredBins = compatibleBins.filter((bin) =>
    bin.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );
  const filteredAccessories = compatibleAccessories.filter((accessory) =>
    accessory.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleConstraintChange = (newConstraint: SpaceConstraint) => {
    updateConstraintForSpace(activeSpace.templateId, newConstraint);
  };

  const handleConstraintDelete = (id: string) => {
    removeConstraintForSpace(activeSpace.templateId, BinSpecIdSchema.parse(id));
  };

  const handleAddBinConstraint = (id: string) => {
    const constraint = {
      ...createSpaceConstraint(id, 1, 0),
      color: binColorForIndex(constraints.length),
    };
    updateConstraintForSpace(activeSpace.templateId, constraint);
  };

  const handleDrillableChange = (nextDrillable: boolean) => {
    setSpaceDrillable(activeSpace.templateId, nextDrillable);
  };

  const handleRailPresentChange = (nextRailPresent: boolean) => {
    setSpaceRailPresent(activeSpace.templateId, nextRailPresent);
  };

  const handleMaxWeightLbsChange = (rawValue: string) => {
    const parsed = Number(rawValue);
    setSpaceMaxWeightLbs(
      activeSpace.templateId,
      rawValue === "" || Number.isNaN(parsed) ? undefined : parsed,
    );
  };

  const renderCatalogItem = (item: BinSpec, testIdPrefix: string) => {
    const binSpecId = BinSpecIdSchema.parse(item.id);
    const isAdded = activeSpace.constraints[binSpecId] !== undefined;
    const installationAllowed = isBinInstallationAllowed(
      item,
      installationConstraints,
    );
    const disabled = isAdded || !installationAllowed;
    const title = getCatalogItemTitle(item, installationAllowed);
    return (
      <div
        key={item.id}
        className={`${styles.catalogItem}${
          installationAllowed ? "" : ` ${styles.catalogItemDisabled}`
        }`}
      >
        <span title={title} className={styles.catalogItemName}>
          {item.name}
        </span>
        <Button
          variant={isAdded ? "ghost" : "secondary"}
          size="sm"
          onClick={() => handleAddBinConstraint(item.id)}
          disabled={disabled}
          title={title}
          aria-label={isAdded ? `${item.name} added` : `Add ${item.name}`}
          data-testid={`${testIdPrefix}-${item.id}`}
          className={isAdded ? styles.addedButton : undefined}
        >
          {isAdded ? "Added" : "+ Add"}
        </Button>
      </div>
    );
  };

  const renderCatalogSection = (
    items: ReadonlyArray<BinSpec>,
    testIdPrefix: string,
    emptyMessage: string,
  ) =>
    items.length === 0 ? (
      <div className={styles.catalogEmpty}>{emptyMessage}</div>
    ) : (
      items.map((item) => renderCatalogItem(item, testIdPrefix))
    );

  return (
    <Panel
      variant="glass"
      padding="md"
      data-testid="constraint-editor-panel"
      className={styles.panel}
    >
      <div className={styles.section}>
        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            data-testid="drillable-toggle"
            checked={drillable}
            onChange={(e) => handleDrillableChange(e.target.checked)}
          />
          Can I drill into this space?
        </label>

        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            data-testid="rail-present-toggle"
            checked={railPresent}
            onChange={(e) => handleRailPresentChange(e.target.checked)}
          />
          Mounting rail present?
        </label>

        <Field label="Max weight limit (lbs)">
          <Input
            type="number"
            size="sm"
            min={0}
            data-testid="max-weight-lbs-input"
            value={maxWeightLbsValue ?? ""}
            onChange={(e) => handleMaxWeightLbsChange(e.target.value)}
          />
        </Field>
      </div>

      <hr className={styles.divider} />

      <div className={styles.section}>
        <h3 className={styles.heading}>Constraints</h3>
        {constraints.length === 0 ? (
          <div className={styles.emptyText}>
            No constraints added. Add bins from the catalog below.
          </div>
        ) : (
          <div className={styles.section}>
            {constraints.map((c) => {
              const binDef = findBinById(ALL_BINS, binId(c.binId));
              const binName = binDef ? binDef.name : c.binId;
              return (
                <Panel
                  key={c.binId}
                  variant="panel"
                  padding="sm"
                  data-testid={`constraint-row-${c.binId}`}
                >
                  <ConstraintRow
                    constraint={c}
                    binName={binName}
                    onChange={handleConstraintChange}
                    onDelete={() => handleConstraintDelete(c.binId)}
                  />
                </Panel>
              );
            })}
          </div>
        )}
      </div>

      <hr className={styles.divider} />

      <div className={styles.section}>
        <h3 className={styles.heading}>Add Bins</h3>
        <Input
          type="text"
          size="sm"
          placeholder="Search catalog..."
          aria-label="Search catalog"
          data-testid="catalog-search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <div className={styles.catalogList}>
          {renderCatalogSection(
            filteredBins,
            "add-bin",
            "No matching bins found",
          )}
        </div>
      </div>

      <hr className={styles.divider} />

      <div className={styles.section}>
        <h3 className={styles.heading}>Add Accessories</h3>
        <div className={styles.catalogList}>
          {renderCatalogSection(
            filteredAccessories,
            "add-accessory",
            "No matching accessories found",
          )}
        </div>
      </div>
    </Panel>
  );
};
