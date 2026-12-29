import type { ParamError } from "@storagemaxxing/catalog/validateParams";
import type {
  AreaId,
  PartId,
  PlacedPartId,
  SpaceId,
  SystemId,
} from "@storagemaxxing/domain/Ids";
import type { ProjectIssue } from "@storagemaxxing/domain/ProjectValidation";
import type { Scope } from "@storagemaxxing/domain/Scope";

export type TargetEntity =
  | "space"
  | "area"
  | "spaceType"
  | "group"
  | "obstruction"
  | "gridInstallation"
  | "placedPart"
  | "rule";

type FailureDetail =
  /** The data does not agree with `PlanCommandSchema`. */
  | {
      readonly reason: "invalid-command";
      readonly issues: readonly {
        readonly path: string;
        readonly message: string;
      }[];
    }
  | { readonly reason: "no-change" }
  | { readonly reason: "duplicate-event-id" }
  | {
      readonly reason: "unknown-target";
      readonly entity: TargetEntity;
      readonly id: string;
    }
  | { readonly reason: "unknown-scope"; readonly scope: Scope }
  | { readonly reason: "unknown-part"; readonly partId: PartId }
  | { readonly reason: "unknown-system"; readonly systemId: SystemId }
  | { readonly reason: "not-a-container"; readonly partId: PartId }
  | { readonly reason: "tile-of-other-grid"; readonly partId: PartId }
  | {
      readonly reason: "invalid-params";
      readonly errors: readonly ParamError[];
    }
  /** The user must release the pin or clear the setting first. */
  | {
      readonly reason: "fixed-position" | "fixed-size" | "fixed-space";
      readonly placedPartId: PlacedPartId;
    }
  /** Parts on two spaces cannot be next to each other. */
  | { readonly reason: "different-spaces" }
  | { readonly reason: "copy-to-itself"; readonly spaceId: SpaceId }
  | {
      readonly reason: "area-would-disappear";
      readonly spaceId: SpaceId;
      readonly areaIds: readonly AreaId[];
    }
  /** The edge is the border of the space. Resize the space instead. */
  | { readonly reason: "edge-at-border"; readonly areaId: AreaId }
  | {
      readonly reason: "areas-not-a-rectangle";
      readonly areaIds: readonly AreaId[];
    }
  /** The project after the command is not consistent. */
  | {
      readonly reason: "inconsistent-project";
      readonly issues: readonly ProjectIssue[];
    }
  | {
      readonly reason: "nothing-to-undo" | "nothing-to-redo" | "unknown-event";
    };

/** Why a change did not occur. The plan stays as it was. */
export type PlanFailure = { readonly ok: false } & FailureDetail;

export const failure = (detail: FailureDetail): PlanFailure => ({
  ok: false,
  ...detail,
});

export const unknownTarget = (entity: TargetEntity, id: string): PlanFailure =>
  failure({ reason: "unknown-target", entity, id });
