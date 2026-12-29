import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { resolveHardChoice } from "@storagemaxxing/domain/Rules";
import type {
  ConflictReason,
  ConstraintEffect,
  ConstraintTarget,
} from "@storagemaxxing/domain/Effects";
import type { KeepTogetherGroupId } from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { FixedPosition } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import { nearestZonesFirst } from "@storagemaxxing/domain/Zone";
import { outlineRegion } from "@storagemaxxing/geometry/Region";
import {
  boxesOverlap,
  clipBox,
  coverBox,
  sharesEdge,
  toFillBox,
  toFillRect,
  type FillBox,
} from "./Boxes";
import type { FillCatalog } from "./FillInput";
import type { ResolvedPart } from "./KeptParts";
import { basesBelow, isInGrid, isMountPermitted } from "./MountConflicts";
import { overlapsRegion } from "./Regions";
import { zoneContext, type SpaceModel } from "./SpaceModel";

type Check = {
  readonly project: Project;
  readonly model: SpaceModel;
  readonly catalog: FillCatalog;
  readonly grids: readonly LayoutGrid[];
};

const partTarget = ({ placedPart }: ResolvedPart): ConstraintTarget =>
  placedPart.settings.fixedPosition !== "none"
    ? {
        kind: "setting",
        placedPartId: placedPart.id,
        setting: "fixedPosition",
      }
    : { kind: "placedPart", placedPartId: placedPart.id };

const FIXED_POSITION_RANK: Readonly<Record<FixedPosition, number>> = {
  none: 0,
  prefer: 1,
  must: 2,
};

const fixedRank = ({ placedPart }: ResolvedPart): number =>
  FIXED_POSITION_RANK[placedPart.settings.fixedPosition];

const conflict = (
  { model }: Check,
  reason: ConflictReason,
  parts: readonly ResolvedPart[],
  detail: {
    readonly target: ConstraintTarget;
    readonly region?: FillBox | null;
  },
): ConstraintEffect => ({
  status: "conflict",
  reason,
  target: detail.target,
  spaceId: model.space.id,
  placedPartIds: parts.map((part) => part.placedPart.id),
  ...(detail.region ? { outline: toFillRect(detail.region) } : {}),
});

const overlaps = (
  check: Check,
  parts: readonly ResolvedPart[],
): readonly ConstraintEffect[] =>
  parts.flatMap((part, index) =>
    parts
      .slice(index + 1)
      .filter((other) => boxesOverlap(part.occupied, other.occupied))
      .map((other) =>
        conflict(check, "overlap", [part, other], {
          target: partTarget(fixedRank(other) > fixedRank(part) ? other : part),
          region: clipBox(part.occupied, other.occupied),
        }),
      ),
  );

/** A limit of 0 obstructs. Another height limit makes a part too high. */
const heightConflicts = (
  check: Check,
  part: ResolvedPart,
): readonly ConstraintEffect[] => {
  const target = partTarget(part);
  const blocking = check.model.barriers.filter(
    (barrier) =>
      barrier.limit < part.height && boxesOverlap(barrier.box, part.nominal),
  );
  const obstructed = blocking.find((barrier) => barrier.limit === 0);
  const low = blocking.find((barrier) => barrier.limit > 0);
  const overUsable = part.height > check.model.usableHeight;
  return [
    ...(obstructed === undefined
      ? []
      : [
          conflict(check, "obstructed", [part], {
            target,
            region: clipBox(obstructed.box, part.nominal),
          }),
        ]),
    ...(low === undefined && !overUsable
      ? []
      : [conflict(check, "too-high", [part], { target })]),
  ];
};

const edgeConflicts = (
  check: Check,
  part: ResolvedPart,
): readonly ConstraintEffect[] => {
  const target = partTarget(part);
  const regions = check.model.regions.filter((region) =>
    overlapsRegion(part.nominal, region),
  );
  return [
    ...(coverBox(check.model.boxes, part.nominal)
      ? []
      : [conflict(check, "outside-space", [part], { target })]),
    ...(regions.length > 1
      ? [conflict(check, "crosses-zone-edge", [part], { target })]
      : []),
  ];
};

const mountConflicts = (
  check: Check,
  part: ResolvedPart,
): readonly ConstraintEffect[] => {
  const { grids, catalog, model } = check;
  const target = partTarget(part);
  return [
    ...(isMountPermitted(part, grids, catalog)
      ? []
      : [conflict(check, "mount-not-permitted", [part], { target })]),
    ...basesBelow(part, grids, catalog).map(({ base, region }) => ({
      ...conflict(check, "overlap", [part], { target, region }),
      placedPartIds: [part.placedPart.id, base.id],
    })),
    // Outside the space, the grid cannot have the cells.
    ...(isInGrid(part, grids, catalog) || !coverBox(model.boxes, part.nominal)
      ? []
      : [conflict(check, "outside-grid", [part], { target })]),
  ];
};

/** A choice applies to a part that is fully in the scope of the rule. */
const choiceFor = ({ project, model }: Check, { nominal }: ResolvedPart) =>
  resolveHardChoice(
    project.rules,
    zoneContext(
      project,
      model.space,
      nearestZonesFirst(model.space.zones)
        .filter(({ outline }) =>
          coverBox(outlineRegion(outline).map(toFillBox), nominal),
        )
        .map((zone) => zone.id),
    ),
  );

const systemOf = ({ catalog }: Check, { placedPart }: ResolvedPart) =>
  placedPart.kind === "catalog"
    ? findPartById(catalog.parts, placedPart.partId)?.systemId
    : undefined;

const choiceConflicts = (
  check: Check,
  part: ResolvedPart,
): readonly ConstraintEffect[] => {
  const rule = choiceFor(check, part);
  if (rule === null) return [];
  const { content } = rule;
  const systemId = systemOf(check, part);
  const isAllowed =
    content.kind === "allowedSystems" &&
    (systemId === undefined || content.systemIds.includes(systemId));
  return isAllowed
    ? []
    : [
        {
          status: "violated",
          reason:
            content.kind === "leaveOpen" ? "left-open" : "system-not-allowed",
          target: { kind: "rule", ruleId: rule.id },
          spaceId: check.model.space.id,
          placedPartIds: [part.placedPart.id],
        },
      ];
};

/** True when each part connects to the first through shared edges. */
const isOneCluster = (parts: readonly ResolvedPart[]): boolean => {
  const grown = parts.reduce<readonly ResolvedPart[]>(
    (cluster) => [
      ...cluster,
      ...parts.filter(
        (part) =>
          !cluster.includes(part) &&
          cluster.some((member) => sharesEdge(member.nominal, part.nominal)),
      ),
    ],
    parts.slice(0, 1),
  );
  return grown.length === parts.length;
};

const membersOf = (project: Project, groupId: KeepTogetherGroupId): number =>
  project.spaces
    .flatMap((space) => space.layout.placedParts)
    .filter((item) => item.settings.keepTogether?.groupId === groupId).length;

const togetherConflicts = (
  check: Check,
  parts: readonly ResolvedPart[],
): readonly ConstraintEffect[] => {
  const groupIds = [
    ...new Set(
      parts.flatMap(
        ({ placedPart }) => placedPart.settings.keepTogether?.groupId ?? [],
      ),
    ),
  ];
  return groupIds.flatMap((groupId) => {
    const members = parts.filter(
      (part) => part.placedPart.settings.keepTogether?.groupId === groupId,
    );
    const apart =
      members.length < membersOf(check.project, groupId) ||
      !isOneCluster(members);
    return apart
      ? [
          conflict(check, "not-adjacent", members, {
            target: { kind: "keepTogether", groupId },
          }),
        ]
      : [];
  });
};

/** Why the kept parts of a space break a rule or cannot be where they are. */
export const partConflicts = (
  check: Check,
  parts: readonly ResolvedPart[],
): readonly ConstraintEffect[] => [
  ...overlaps(check, parts),
  ...parts.flatMap((part) => [
    ...heightConflicts(check, part),
    ...edgeConflicts(check, part),
    ...mountConflicts(check, part),
    ...choiceConflicts(check, part),
  ]),
  ...togetherConflicts(check, parts),
];
