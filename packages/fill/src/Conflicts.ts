import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { isSystemAllowed } from "@storagemaxxing/domain/Rules";
import type {
  ConflictReason,
  ConstraintEffect,
  ConstraintTarget,
} from "@storagemaxxing/domain/Effects";
import type { AreaId, KeepTogetherGroupId } from "@storagemaxxing/domain/Ids";
import type { FixedPosition } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import { resolveNearestScoped } from "@storagemaxxing/domain/Scope";
import {
  boxContains,
  boxesOverlap,
  clipBox,
  sharesEdge,
  toFillRect,
  type FillBox,
} from "./Boxes";
import type { FillCatalog } from "./FillInput";
import type { ResolvedPart } from "./KeptParts";
import { areaContext, type SpaceModel } from "./SpaceModel";

type Check = {
  readonly project: Project;
  readonly model: SpaceModel;
  readonly catalog: FillCatalog;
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
      .filter((other) => boxesOverlap(part.nominal, other.nominal))
      .map((other) =>
        conflict(check, "overlap", [part, other], {
          target: partTarget(fixedRank(other) > fixedRank(part) ? other : part),
          region: clipBox(part.nominal, other.nominal),
        }),
      ),
  );

/** A full obstruction obstructs. A height limit makes a part too high. */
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
  const areas = check.model.areas.filter((area) =>
    boxesOverlap(area.box, part.nominal),
  );
  return [
    ...(boxContains(check.model.bounds, part.nominal)
      ? []
      : [conflict(check, "outside-space", [part], { target })]),
    ...(areas.length > 1
      ? [conflict(check, "crosses-area-edge", [part], { target })]
      : []),
  ];
};

const excludingRule = (
  { project, model }: Check,
  areaId: AreaId | undefined,
) => {
  const context = areaContext(project, model.space, areaId);
  return resolveNearestScoped(
    project.rules.filter(
      (item) =>
        item.strength === "hard" && item.content.kind === "allowedSystems",
    ),
    context,
  );
};

const systemConflicts = (
  check: Check,
  part: ResolvedPart,
): readonly ConstraintEffect[] => {
  const { project, model, catalog } = check;
  const { placedPart } = part;
  if (placedPart.kind !== "catalog") return [];
  const systemId = findPartById(catalog.parts, placedPart.partId)?.systemId;
  if (systemId === undefined) return [];
  const touched = model.areas.filter((area) =>
    boxesOverlap(area.box, part.nominal),
  );
  const areaIds = touched.length === 0 ? [undefined] : touched.map((a) => a.id);
  const refusing = areaIds.filter(
    (areaId) =>
      !isSystemAllowed(
        project.rules,
        areaContext(project, model.space, areaId),
        systemId,
      ),
  );
  const rule = refusing.length === 0 ? null : excludingRule(check, refusing[0]);
  return rule === null
    ? []
    : [
        {
          status: "violated",
          reason: "system-not-allowed",
          target: { kind: "rule", ruleId: rule.id },
          spaceId: model.space.id,
          placedPartIds: [placedPart.id],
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
    ...systemConflicts(check, part),
  ]),
  ...togetherConflicts(check, parts),
];
