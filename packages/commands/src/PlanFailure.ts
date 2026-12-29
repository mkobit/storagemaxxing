import type { ParamError } from "@storagemaxxing/catalog/validateParams";
import type {
  LayoutGridId,
  PackId,
  PartId,
  PlacedPartId,
  RuleId,
  SpaceId,
  SystemId,
  ZoneId,
} from "@storagemaxxing/domain/Ids";
import type { ProjectIssue } from "@storagemaxxing/domain/ProjectValidation";
import type { RuleContent } from "@storagemaxxing/domain/Rules";
import type { Scope } from "@storagemaxxing/domain/Scope";

export type TargetEntity =
  | "space"
  | "zone"
  | "spaceType"
  | "group"
  | "layoutGrid"
  | "placedPart"
  | "rule"
  | "inventoryItem"
  | "importedSystem";

type ZoneConflict = {
  readonly spaceId: SpaceId;
  readonly zoneIds: readonly [ZoneId, ZoneId];
};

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
  | { readonly reason: "not-a-base"; readonly partId: PartId }
  | { readonly reason: "base-of-other-grid"; readonly partId: PartId }
  /** The part cannot be loose, and the catalog has none of its grids. */
  | { readonly reason: "no-mount" }
  | {
      readonly reason: "grid-outside-space";
      readonly layoutGridId: LayoutGridId;
    }
  /** The base, or a grid without a base, cannot be in these zones. */
  | {
      readonly reason: "grid-in-blocked-zone";
      readonly zoneIds: readonly ZoneId[];
    }
  | {
      readonly reason: "grids-overlap";
      readonly layoutGridIds: readonly LayoutGridId[];
    }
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
      readonly reason: "zone-would-disappear";
      readonly spaceId: SpaceId;
      readonly zoneIds: readonly ZoneId[];
    }
  /** The new edge does not go through the zone. `null`: through the space. */
  | {
      readonly reason: "split-outside";
      readonly spaceId: SpaceId;
      readonly zoneId: ZoneId | null;
    }
  /** The two zones together do not have a shape that a zone can have. */
  | {
      readonly reason: "cannot-merge-zones";
      readonly zoneIds: readonly [ZoneId, ZoneId];
    }
  /**
   * Two zones with a choice rule must be apart, or one must be fully inside
   * the other.
   */
  | {
      readonly reason: "zones-conflict";
      readonly conflicts: readonly ZoneConflict[];
    }
  /** Only a systems rule or a quantity rule can be a preference. */
  | {
      readonly reason: "always-hard";
      readonly ruleKind: RuleContent["kind"];
    }
  /** A count in each space is only for a project or a group. */
  | { readonly reason: "per-space-not-allowed"; readonly scope: Scope }
  /**
   * `needed` is the number of parts that the command would give, without the
   * automatic parts, which a refill can remove.
   */
  | {
      readonly reason: "above-inventory-count";
      readonly parts: readonly {
        readonly partId: PartId;
        readonly count: number;
        readonly needed: number;
      }[];
    }
  | { readonly reason: "unknown-pack"; readonly packId: PackId }
  /** The project has an imported system with this ID. */
  | { readonly reason: "system-exists"; readonly systemId: SystemId }
  /** Remove these parts and rules first, or change them. */
  | {
      readonly reason: "system-in-use";
      readonly systemId: SystemId;
      readonly placedPartIds: readonly PlacedPartId[];
      readonly ruleIds: readonly RuleId[];
    }
  /** The user cannot change the size of a built-in part. */
  | { readonly reason: "not-imported"; readonly partId: PartId }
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
