import type { Project } from "@storagemaxxing/domain/Project";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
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
