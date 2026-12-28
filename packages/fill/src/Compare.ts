import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { GapReason } from "@storagemaxxing/domain/Gap";
import { constraintId, type SystemId } from "@storagemaxxing/domain/Ids";
import {
  isKeptOnRefill,
  type Placement,
} from "@storagemaxxing/domain/Placement";
import type { Surface } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { projectScope } from "@storagemaxxing/domain/Scope";
import { outlineArea } from "@storagemaxxing/geometry/Outline";
import { boxArea, takeBoxes, totalBoxArea } from "./Boxes";
import { systemCapabilities, type SystemCapabilities } from "./Capabilities";
import { fillScope, type FillScope, type ScopeFill } from "./Fill";
import type { FillCatalog, FillSettings } from "./FillInput";
import type { SurfaceFill } from "./FillLayout";
import { resolveBoxes, type ResolvedBox } from "./KeptBoxes";
import { modelSurface } from "./SurfaceModel";

/** What one system gives for a scope. Areas are in square micrometres. */
export type SystemComparison = {
  readonly systemId: SystemId;
  readonly totalArea: number;
  /** All box bodies, also kept boxes of other systems. */
  readonly usedArea: number;
  readonly clearanceArea: number;
  readonly reservedArea: number;
  readonly offGridArea: number;
  readonly tooSmallArea: number;
  readonly freeArea: number;
  /** Boxes of the compared system. */
  readonly partCount: number;
  /** Kept boxes of other systems and custom boxes. */
  readonly otherPartCount: number;
  readonly otherUsedArea: number;
  /** Outer volume of the boxes of the system, in cubic millimetres. */
  readonly approxCapacityMm3: number;
  /** Height of the tallest box, in micrometres. */
  readonly usedHeight: number;
  readonly capabilities: SystemCapabilities;
  readonly conflicts: readonly ConstraintEffect[];
};

const systemOf = (
  catalog: FillCatalog,
  placement: Placement,
): SystemId | undefined =>
  placement.kind === "catalog"
    ? findPartById(catalog.parts, placement.partId)?.systemId
    : undefined;

/**
 * A grid of another system goes away, unless a kept box is mounted on a grid
 * of that kind.
 */
const gridsFor = (
  surface: Surface,
  systemId: SystemId,
  catalog: FillCatalog,
): Surface => {
  const own =
    catalog.systems.find((item) => item.id === systemId)?.gridIds ?? [];
  const mounted = surface.layout.placements
    .filter(isKeptOnRefill)
    .flatMap((placement) => {
      const part =
        placement.kind === "catalog"
          ? findPartById(catalog.parts, placement.partId)
          : undefined;
      return part?.kind === "container"
        ? (part.gridFootprint?.gridId ?? [])
        : [];
    });
  return {
    ...surface,
    layout: {
      ...surface.layout,
      gridInstallations: surface.layout.gridInstallations.filter(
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
  surfaces: project.surfaces.map((surface) =>
    gridsFor(surface, systemId, catalog),
  ),
  constraints: [
    ...project.constraints.filter(
      (item) => item.rule.kind !== "allowedSystems",
    ),
    {
      id: constraintId("compared-system"),
      scope: projectScope(project.id),
      strength: "hard",
      rule: { kind: "allowedSystems", systemIds: [systemId] },
    },
  ],
});

type SurfaceTotals = {
  readonly totalArea: number;
  readonly own: readonly ResolvedBox[];
  readonly other: readonly ResolvedBox[];
  readonly usedArea: number;
  readonly otherUsedArea: number;
  readonly fill: SurfaceFill;
};

const coveredArea = (
  bounds: Parameters<typeof takeBoxes>[0][number],
  boxes: readonly ResolvedBox[],
): number =>
  boxArea(bounds) -
  totalBoxArea(
    takeBoxes(
      [bounds],
      boxes.map((box) => box.body),
    ).rest,
  );

const surfaceTotals = (
  project: Project,
  fill: SurfaceFill,
  systemId: SystemId,
  catalog: FillCatalog,
): readonly SurfaceTotals[] => {
  const model = modelSurface(project, fill.surfaceId);
  if (model === null) return [];
  const { boxes } = resolveBoxes(
    fill.placements,
    catalog,
    fill.gridInstallations,
  );
  const isOwn = (box: ResolvedBox) =>
    systemOf(catalog, box.placement) === systemId;
  const own = boxes.filter(isOwn);
  const other = boxes.filter((box) => !isOwn(box));
  return [
    {
      totalArea: boxArea(model.bounds),
      own,
      other,
      usedArea: coveredArea(model.bounds, boxes),
      otherUsedArea: coveredArea(model.bounds, other),
      fill,
    },
  ];
};

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

const volumeMm3 = ({ body, height }: ResolvedBox): number =>
  (boxArea(body) / 1_000_000) * (height / 1_000);

const gapArea = (
  surfaces: readonly SurfaceTotals[],
  reason: GapReason,
): number =>
  sum(
    surfaces.flatMap(({ fill }) =>
      fill.gaps
        .filter((gap) => gap.reason === reason)
        .map((gap) => outlineArea(gap.outline)),
    ),
  );

const summarize = (
  systemId: SystemId,
  surfaces: readonly SurfaceTotals[],
  detail: {
    readonly scope: ScopeFill;
    readonly capabilities: SystemCapabilities;
  },
): SystemComparison => {
  const own = surfaces.flatMap((surface) => surface.own);
  const other = surfaces.flatMap((surface) => surface.other);
  return {
    systemId,
    totalArea: sum(surfaces.map((surface) => surface.totalArea)),
    usedArea: sum(surfaces.map((surface) => surface.usedArea)),
    clearanceArea: gapArea(surfaces, "clearance"),
    reservedArea: gapArea(surfaces, "reserved"),
    offGridArea: gapArea(surfaces, "off-grid"),
    tooSmallArea: gapArea(surfaces, "too-small"),
    freeArea: gapArea(surfaces, "free"),
    partCount: own.length,
    otherPartCount: other.length,
    otherUsedArea: sum(surfaces.map((surface) => surface.otherUsedArea)),
    approxCapacityMm3: Math.round(sum(own.map(volumeMm3))),
    usedHeight: Math.max(0, ...[...own, ...other].map((box) => box.height)),
    capabilities: detail.capabilities,
    conflicts: [
      ...detail.scope.surfaces.flatMap((fill) => fill.effects),
      ...detail.scope.effects,
    ].filter(
      (effect) =>
        effect.status === "satisfied" || effect.reason !== "system-not-allowed",
    ),
  };
};

/**
 * Fill a scope once with each system and give its totals. The compared system
 * replaces the allowed-systems rules. Kept boxes of other systems stay.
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
      const surfaces = filled.surfaces.flatMap((fill) =>
        surfaceTotals(compared, fill, systemId, catalog),
      );
      return summarize(systemId, surfaces, {
        scope: filled,
        capabilities: systemCapabilities(systemId, catalog, settings),
      });
    },
  );
