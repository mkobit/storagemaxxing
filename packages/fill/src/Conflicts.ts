import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { isSystemAllowed } from "@storagemaxxing/domain/Constraints";
import type {
  ConflictReason,
  ConstraintEffect,
  ConstraintTarget,
} from "@storagemaxxing/domain/Effects";
import type { AreaId, KeepTogetherGroupId } from "@storagemaxxing/domain/Ids";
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
import type { ResolvedBox } from "./KeptBoxes";
import { areaContext, type SurfaceModel } from "./SurfaceModel";

type Check = {
  readonly project: Project;
  readonly model: SurfaceModel;
  readonly catalog: FillCatalog;
};

const boxTarget = ({ placement }: ResolvedBox): ConstraintTarget =>
  placement.constraints.fixedPosition
    ? {
        kind: "placementConstraint",
        placementId: placement.id,
        constraint: "fixedPosition",
      }
    : { kind: "placement", placementId: placement.id };

const conflict = (
  { model }: Check,
  reason: ConflictReason,
  boxes: readonly ResolvedBox[],
  detail: {
    readonly target: ConstraintTarget;
    readonly region?: FillBox | null;
  },
): ConstraintEffect => ({
  status: "conflict",
  reason,
  target: detail.target,
  surfaceId: model.surface.id,
  placementIds: boxes.map((box) => box.placement.id),
  ...(detail.region ? { outline: toFillRect(detail.region) } : {}),
});

const overlaps = (
  check: Check,
  boxes: readonly ResolvedBox[],
): readonly ConstraintEffect[] =>
  boxes.flatMap((box, index) =>
    boxes
      .slice(index + 1)
      .filter((other) => boxesOverlap(box.nominal, other.nominal))
      .map((other) => {
        const fixed = [box, other].find(
          (item) => item.placement.constraints.fixedPosition,
        );
        return conflict(check, "overlap", [box, other], {
          target: boxTarget(fixed ?? box),
          region: clipBox(box.nominal, other.nominal),
        });
      }),
  );

/** A full obstruction obstructs. A height limit makes a box too high. */
const heightConflicts = (
  check: Check,
  box: ResolvedBox,
): readonly ConstraintEffect[] => {
  const target = boxTarget(box);
  const blocking = check.model.barriers.filter(
    (barrier) =>
      barrier.limit < box.height && boxesOverlap(barrier.box, box.nominal),
  );
  const obstructed = blocking.find((barrier) => barrier.limit === 0);
  const low = blocking.find((barrier) => barrier.limit > 0);
  const overUsable = box.height > check.model.usableHeight;
  return [
    ...(obstructed === undefined
      ? []
      : [
          conflict(check, "obstructed", [box], {
            target,
            region: clipBox(obstructed.box, box.nominal),
          }),
        ]),
    ...(low === undefined && !overUsable
      ? []
      : [conflict(check, "too-high", [box], { target })]),
  ];
};

const edgeConflicts = (
  check: Check,
  box: ResolvedBox,
): readonly ConstraintEffect[] => {
  const target = boxTarget(box);
  const areas = check.model.areas.filter((area) =>
    boxesOverlap(area.box, box.nominal),
  );
  return [
    ...(boxContains(check.model.bounds, box.nominal)
      ? []
      : [conflict(check, "outside-surface", [box], { target })]),
    ...(areas.length > 1
      ? [conflict(check, "crosses-area-edge", [box], { target })]
      : []),
  ];
};

const excludingRule = (
  { project, model }: Check,
  areaId: AreaId | undefined,
) => {
  const context = areaContext(project, model.surface, areaId);
  return resolveNearestScoped(
    project.constraints.filter(
      (item) => item.strength === "hard" && item.rule.kind === "allowedSystems",
    ),
    context,
  );
};

const systemConflicts = (
  check: Check,
  box: ResolvedBox,
): readonly ConstraintEffect[] => {
  const { project, model, catalog } = check;
  const { placement } = box;
  if (placement.kind !== "catalog") return [];
  const systemId = findPartById(catalog.parts, placement.partId)?.systemId;
  if (systemId === undefined) return [];
  const touched = model.areas.filter((area) =>
    boxesOverlap(area.box, box.nominal),
  );
  const areaIds = touched.length === 0 ? [undefined] : touched.map((a) => a.id);
  const refusing = areaIds.filter(
    (areaId) =>
      !isSystemAllowed(
        project.constraints,
        areaContext(project, model.surface, areaId),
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
          target: { kind: "rule", constraintId: rule.id },
          surfaceId: model.surface.id,
          placementIds: [placement.id],
        },
      ];
};

/** True when each box connects to the first through shared edges. */
const isOneCluster = (boxes: readonly ResolvedBox[]): boolean => {
  const grown = boxes.reduce<readonly ResolvedBox[]>(
    (cluster) => [
      ...cluster,
      ...boxes.filter(
        (box) =>
          !cluster.includes(box) &&
          cluster.some((member) => sharesEdge(member.nominal, box.nominal)),
      ),
    ],
    boxes.slice(0, 1),
  );
  return grown.length === boxes.length;
};

const membersOf = (project: Project, groupId: KeepTogetherGroupId): number =>
  project.surfaces
    .flatMap((surface) => surface.layout.placements)
    .filter((item) => item.constraints.keepTogether?.groupId === groupId)
    .length;

const togetherConflicts = (
  check: Check,
  boxes: readonly ResolvedBox[],
): readonly ConstraintEffect[] => {
  const groupIds = [
    ...new Set(
      boxes.flatMap(
        ({ placement }) => placement.constraints.keepTogether?.groupId ?? [],
      ),
    ),
  ];
  return groupIds.flatMap((groupId) => {
    const members = boxes.filter(
      (box) => box.placement.constraints.keepTogether?.groupId === groupId,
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

/** Why the kept boxes of a surface break a rule or cannot be where they are. */
export const boxConflicts = (
  check: Check,
  boxes: readonly ResolvedBox[],
): readonly ConstraintEffect[] => [
  ...overlaps(check, boxes),
  ...boxes.flatMap((box) => [
    ...heightConflicts(check, box),
    ...edgeConflicts(check, box),
    ...systemConflicts(check, box),
  ]),
  ...togetherConflicts(check, boxes),
];
