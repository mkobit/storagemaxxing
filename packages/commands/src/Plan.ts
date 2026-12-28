import type {
  ConstraintEffect,
  SurfaceEffect,
} from "@storagemaxxing/domain/Effects";
import type { Event } from "@storagemaxxing/domain/Event";
import type { PlanHistory } from "@storagemaxxing/domain/History";
import type { EventId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import type { PlanFailure } from "./PlanFailure";

/** A project and the changes that made it. */
export type Plan = {
  readonly project: Project;
  readonly history: PlanHistory;
};

/** What the gaps and the conflicts of a layout depend on. */
export type LayoutView = {
  readonly catalog: FillCatalog;
  /** Use parts with illustrative dimensions, which are not real products. */
  readonly includeIllustrative?: boolean;
};

/** All that a command cannot know itself. */
export type CommandContext = LayoutView & {
  readonly eventId: EventId;
  /** ISO 8601. */
  readonly timestamp: string;
  /** The prefix of each new ID. A short seed keeps shared links short. */
  readonly idSeed: string;
};

export type PlanEffects = {
  /** One for each surface that changed, in project order. */
  readonly surfaceEffects: readonly SurfaceEffect[];
  /** The conflicts and the rules of the surfaces that the change affects. */
  readonly constraintEffects: readonly ConstraintEffect[];
};

export type CommandResult =
  | {
      readonly ok: true;
      readonly plan: Plan;
      readonly event: Event;
      readonly effects: PlanEffects;
    }
  | PlanFailure;

export type NavigationResult =
  | { readonly ok: true; readonly plan: Plan; readonly effects: PlanEffects }
  | PlanFailure;
