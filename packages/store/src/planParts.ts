import type { LayoutView, Plan } from "@storagemaxxing/commands/Plan";
import type { PlanEnvironment } from "./planEnvironment";
import type { PlanSession } from "./planSession";
import type { PlanStorage } from "./PlanStorage";

/** What the app supplies to a plan store. */
export type PlanStoreParts = {
  readonly storage: PlanStorage;
  readonly environment: PlanEnvironment;
  readonly view: LayoutView;
};

/** What the actions of a plan store use. */
export type PlanParts = PlanStoreParts & { readonly session: PlanSession };

export const openPlanOf = ({
  session,
}: Pick<PlanParts, "session">): Plan | null =>
  session.state.getState().open?.plan ?? null;
