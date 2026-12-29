import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { GapReason } from "@storagemaxxing/domain/Gap";
import { ruleId, type SystemId } from "@storagemaxxing/domain/Ids";
import {
  isKeptOnRefill,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { projectScope } from "@storagemaxxing/domain/Scope";
import { outlineArea } from "@storagemaxxing/geometry/Outline";
import { boxArea, takeBoxes, totalBoxArea } from "./Boxes";
import { systemCapabilities, type SystemCapabilities } from "./Capabilities";
import { fillScope, type FillScope, type ScopeFill } from "./Fill";
import type { FillCatalog, FillSettings } from "./FillInput";
import type { SpaceFill } from "./FillLayout";
import { resolveParts, type ResolvedPart } from "./KeptParts";
import { modelSpace } from "./SpaceModel";

/** What one system gives for a scope. Areas are in square micrometres. */
export type SystemComparison = {
  readonly systemId: SystemId;
  readonly totalArea: number;
  /** All part bodies, also kept parts of other systems. */
  readonly usedArea: number;
  readonly clearanceArea: number;
  readonly reservedArea: number;
  readonly offGridArea: number;
  readonly tooSmallArea: number;
  readonly freeArea: number;
  /** Parts of the compared system. */
  readonly partCount: number;
  /** Kept parts of other systems and custom parts. */
  readonly otherPartCount: number;
  readonly otherUsedArea: number;
  /** Outer volume of the parts of the system, in cubic millimetres. */
  readonly approxCapacityMm3: number;
  /** Height of the tallest part, in micrometres. */
  readonly usedHeight: number;
  readonly capabilities: SystemCapabilities;
  readonly conflicts: readonly ConstraintEffect[];
};

const systemOf = (
  catalog: FillCatalog,
  placedPart: PlacedPart,
): SystemId | undefined =>
  placedPart.kind === "catalog"
    ? findPartById(catalog.parts, placedPart.partId)?.systemId
    : undefined;

/**
 * A grid of another system goes away, unless a kept part is mounted on a grid
 * of that kind.
 */
const gridsFor = (
  space: Space,
  systemId: SystemId,
  catalog: FillCatalog,
): Space => {
  const own =
    catalog.systems.find((item) => item.id === systemId)?.gridIds ?? [];
  const mounted = space.layout.placedParts
    .filter(isKeptOnRefill)
    .flatMap((placedPart) => {
      const part =
        placedPart.kind === "catalog"
          ? findPartById(catalog.parts, placedPart.partId)
          : undefined;
      return part?.kind === "container"
        ? (part.gridFootprint?.gridId ?? [])
        : [];
    });
  return {
    ...space,
    layout: {
      ...space.layout,
      gridInstallations: space.layout.gridInstallations.filter(
        (grid) => own.includes(grid.gridId) || mounted.includes(grid.gridId),
      ),
    },
  };
};

/** `project` with `systemId` as its only rule about allowed systems. */
const onlySystem = (
  project: Project,
  systemId: SystemId,
  catalog: FillCatalog,
): Project => ({
  ...project,
  spaces: project.spaces.map((space) => gridsFor(space, systemId, catalog)),
  rules: [
    ...project.rules.filter((item) => item.content.kind !== "allowedSystems"),
    {
      id: ruleId("compared-system"),
      scope: projectScope(project.id),
      strength: "hard",
      content: { kind: "allowedSystems", systemIds: [systemId] },
    },
  ],
});

type SpaceTotals = {
  readonly totalArea: number;
  readonly own: readonly ResolvedPart[];
  readonly other: readonly ResolvedPart[];
  readonly usedArea: number;
  readonly otherUsedArea: number;
  readonly fill: SpaceFill;
};

const coveredArea = (
  bounds: Parameters<typeof takeBoxes>[0][number],
  parts: readonly ResolvedPart[],
): number =>
  boxArea(bounds) -
  totalBoxArea(
    takeBoxes(
      [bounds],
      parts.map((part) => part.body),
    ).rest,
  );

const spaceTotals = (
  project: Project,
  fill: SpaceFill,
  systemId: SystemId,
  catalog: FillCatalog,
): readonly SpaceTotals[] => {
  const model = modelSpace(project, fill.spaceId);
  if (model === null) return [];
  const { parts } = resolveParts(
    fill.placedParts,
    catalog,
    fill.gridInstallations,
  );
  const isOwn = (part: ResolvedPart) =>
    systemOf(catalog, part.placedPart) === systemId;
  const own = parts.filter(isOwn);
  const other = parts.filter((part) => !isOwn(part));
  return [
    {
      totalArea: boxArea(model.bounds),
      own,
      other,
      usedArea: coveredArea(model.bounds, parts),
      otherUsedArea: coveredArea(model.bounds, other),
      fill,
    },
  ];
};

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

const volumeMm3 = ({ body, height }: ResolvedPart): number =>
  (boxArea(body) / 1_000_000) * (height / 1_000);

const gapArea = (spaces: readonly SpaceTotals[], reason: GapReason): number =>
  sum(
    spaces.flatMap(({ fill }) =>
      fill.gaps
        .filter((gap) => gap.reason === reason)
        .map((gap) => outlineArea(gap.outline)),
    ),
  );

const summarize = (
  systemId: SystemId,
  spaces: readonly SpaceTotals[],
  detail: {
    readonly scope: ScopeFill;
    readonly capabilities: SystemCapabilities;
  },
): SystemComparison => {
  const own = spaces.flatMap((space) => space.own);
  const other = spaces.flatMap((space) => space.other);
  return {
    systemId,
    totalArea: sum(spaces.map((space) => space.totalArea)),
    usedArea: sum(spaces.map((space) => space.usedArea)),
    clearanceArea: gapArea(spaces, "clearance"),
    reservedArea: gapArea(spaces, "reserved"),
    offGridArea: gapArea(spaces, "off-grid"),
    tooSmallArea: gapArea(spaces, "too-small"),
    freeArea: gapArea(spaces, "free"),
    partCount: own.length,
    otherPartCount: other.length,
    otherUsedArea: sum(spaces.map((space) => space.otherUsedArea)),
    approxCapacityMm3: Math.round(sum(own.map(volumeMm3))),
    usedHeight: Math.max(0, ...[...own, ...other].map((part) => part.height)),
    capabilities: detail.capabilities,
    conflicts: [
      ...detail.scope.spaces.flatMap((fill) => fill.effects),
      ...detail.scope.effects,
    ].filter(
      (effect) =>
        effect.status === "satisfied" || effect.reason !== "system-not-allowed",
    ),
  };
};

/**
 * Fill a scope once with each system and give its totals. The compared system
 * replaces the allowed-systems rules. Kept parts of other systems stay.
 */
export const compareSystems = (
  project: Project,
  scope: FillScope,
  catalog: FillCatalog,
  settings: FillSettings & { readonly systemIds?: readonly SystemId[] },
): readonly SystemComparison[] =>
  (settings.systemIds ?? catalog.systems.map((system) => system.id)).map(
    (systemId) => {
      const compared = onlySystem(project, systemId, catalog);
      const filled = fillScope(compared, scope, catalog, settings);
      const spaces = filled.spaces.flatMap((fill) =>
        spaceTotals(compared, fill, systemId, catalog),
      );
      return summarize(systemId, spaces, {
        scope: filled,
        capabilities: systemCapabilities(systemId, catalog, settings),
      });
    },
  );
