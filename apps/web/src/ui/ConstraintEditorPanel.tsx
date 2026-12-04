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
import type { SpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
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

const SYSTEM_KEYWORDS = ["akromils", "schaller"] as const;

const detectSpaceSystem = (
  activeSpace: {
    readonly system?: string;
    readonly templateId: string;
    readonly name: string;
  },
  constraints: readonly SpaceConstraint[],
): string => {
  if (activeSpace.system) return activeSpace.system;
  if (constraints.length > 0) {
    const binDef = findBinById(ALL_BINS, binId(constraints[0].binId));
    if (binDef?.system) return binDef.system;
  }
  const lowerId = activeSpace.templateId.toLowerCase();
  const lowerName = activeSpace.name.toLowerCase();
  return (
    SYSTEM_KEYWORDS.find(
      (kw) => lowerId.includes(kw) || lowerName.includes(kw),
    ) ?? "gridfinity"
  );
};

const parseMaxWeightLbsInput = (rawValue: string): number | undefined => {
  if (rawValue === "") return undefined;
  const parsed = Number(rawValue);
  return Number.isNaN(parsed) ? undefined : parsed;
};

const getTemplateSettings = (activeTemplate: SpaceTemplate | undefined) => {
  const installationConstraints = activeTemplate?.installationConstraints ?? [];
  const maxWeightConstraint = installationConstraints.find(
    (c) => c.type === "maxWeightLbs",
  );
  return {
    installationConstraints,
    drillable: !installationConstraints.some((c) => c.type === "noDrill"),
    railPresent: installationConstraints.some((c) => c.type === "railPresent"),
    maxWeightLbsValue: maxWeightConstraint?.value,
    obstacles: activeTemplate?.obstacles ?? [],
  };
};

const matchesCatalogSearch = (
  item: BinSpec,
  normalizedQuery: string,
): boolean =>
  item.name.toLowerCase().includes(normalizedQuery) ||
  item.sku.toLowerCase().includes(normalizedQuery);

type CatalogItemRowProps = {
  readonly item: BinSpec;
  readonly testIdPrefix: string;
  readonly isAdded: boolean;
  readonly installationAllowed: boolean;
  readonly onAdd: (id: string) => void;
};

const CatalogItemRow: React.FC<CatalogItemRowProps> = ({
  item,
  testIdPrefix,
  isAdded,
  installationAllowed,
  onAdd,
}) => {
  const disabled = isAdded || !installationAllowed;
  const title = getCatalogItemTitle(item, installationAllowed);
  return (
    <div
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
        onClick={() => onAdd(item.id)}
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
  const clearObstaclesForSpace = useStore(
    (state) => state.clearObstaclesForSpace,
  );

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
  const {
    installationConstraints,
    drillable,
    railPresent,
    maxWeightLbsValue,
    obstacles,
  } = getTemplateSettings(activeTemplate);

  const detectedSystem = detectSpaceSystem(activeSpace, constraints);

  const compatibleItems = ALL_BINS.filter(
    (item) => item.system === detectedSystem,
  );
  const compatibleBins = compatibleItems.filter((item) => item.kind === "bin");
  const compatibleAccessories = compatibleItems.filter(
    (item) => item.kind === "accessory",
  );

  const normalizedQuery = searchQuery.toLowerCase();
  const filteredBins = compatibleBins.filter((bin) =>
    matchesCatalogSearch(bin, normalizedQuery),
  );
  const filteredAccessories = compatibleAccessories.filter((accessory) =>
    matchesCatalogSearch(accessory, normalizedQuery),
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
    setSpaceMaxWeightLbs(
      activeSpace.templateId,
      parseMaxWeightLbsInput(rawValue),
    );
  };

  const handleClearObstacles = () => {
    clearObstaclesForSpace(activeSpace.templateId);
  };

  const renderCatalogSection = (
    items: ReadonlyArray<BinSpec>,
    testIdPrefix: string,
    emptyMessage: string,
  ) =>
    items.length === 0 ? (
      <div className={styles.catalogEmpty}>{emptyMessage}</div>
    ) : (
      items.map((item) => {
        const binSpecId = BinSpecIdSchema.parse(item.id);
        return (
          <CatalogItemRow
            key={item.id}
            item={item}
            testIdPrefix={testIdPrefix}
            isAdded={activeSpace.constraints[binSpecId] !== undefined}
            installationAllowed={isBinInstallationAllowed(
              item,
              installationConstraints,
            )}
            onAdd={handleAddBinConstraint}
          />
        );
      })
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

        {obstacles.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleClearObstacles}
            data-testid="clear-obstacles"
          >
            Clear obstacles
          </Button>
        )}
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
