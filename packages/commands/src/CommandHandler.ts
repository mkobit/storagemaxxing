import type { LayoutGridId, SpaceId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { FillScope } from "@storagemaxxing/fill/Fill";
import type { LayoutView } from "./Plan";
import type { PlanCommand } from "./PlanCommand";
import type { PlanFailure } from "./PlanFailure";

/** The project after a command and before the refill. */
export type Draft =
  | {
      readonly ok: true;
      readonly project: Project;
      /** `affected`: the spaces with a change that the layout depends on. */
      readonly refill:
        | "affected"
        | "none"
        | FillScope
        | { readonly kind: "spaces"; readonly spaceIds: readonly SpaceId[] };
      /** The refill keeps all parts on this grid, also the ones from fill. */
      readonly hold?: {
        readonly spaceId: SpaceId;
        readonly layoutGridId: LayoutGridId;
      };
    }
  | PlanFailure;

export type CommandTools = {
  readonly catalog: LayoutView["catalog"];
  /** New IDs. Call it one time for each command. */
  readonly newIds: (count: number) => readonly string[];
};

export type CommandByKind = {
  readonly [C in PlanCommand as C["kind"]]: C;
};

export type CommandHandlers = {
  readonly [K in keyof CommandByKind]: (
    project: Project,
    command: CommandByKind[K],
    tools: CommandTools,
  ) => Draft;
};

export const draftOf = (project: Project): Draft => ({
  ok: true,
  project,
  refill: "affected",
});
