import type { Plan } from "@storagemaxxing/commands/Plan";
import type { ProjectIssue } from "@storagemaxxing/domain/ProjectValidation";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { OpenProject, PlanState, SaveStatus } from "./PlanState";
import type { PlanStorage, SavedPlan } from "./PlanStorage";

/** What the database has of the open plan. The UI does not see it. */
type Progress = {
  /** `null` when the project is not in the database yet. */
  readonly saved: SavedPlan | null;
  /** The plan that `saved` describes. */
  readonly savedPlan: Plan | null;
  /** The save that is in progress. It ends when the last plan is saved. */
  readonly saving: Promise<void> | null;
};

const NO_PROGRESS: Progress = { saved: null, savedPlan: null, saving: null };

type PlanToShow = Omit<OpenProject, "save"> & {
  readonly stored: {
    readonly saved: SavedPlan;
    readonly savedAt: string;
  } | null;
};

export type PlanSession = {
  readonly state: Pick<
    StoreApi<PlanState>,
    "getState" | "getInitialState" | "subscribe"
  >;
  /** Put another plan in the place of the open plan. */
  readonly show: (next: PlanToShow | null) => void;
  /** Set the open plan and start to save it. */
  readonly change: (plan: Plan, issues: readonly ProjectIssue[]) => void;
  readonly hasUnsavedChanges: () => boolean;
  /** Save until the database has the open plan, or until a save fails. */
  readonly settle: () => Promise<void>;
  /** Wait for the save that is in progress, but do not start one. */
  readonly waitForSave: () => Promise<void>;
  readonly lastSaved: () => SavedPlan | null;
};

/**
 * The open plan and its saves. One save runs at a time, and each save writes
 * the newest plan. Thus an older plan cannot replace a newer one.
 */
export const createPlanSession = (
  storage: PlanStorage,
  now: () => string,
): PlanSession => {
  const state = createStore<PlanState>(() => ({ open: null }));
  /** A new store for each open plan, so that a late save cannot change it. */
  const current = createStore(() => ({
    progress: createStore<Progress>(() => NO_PROGRESS),
  }));

  const setSave = (save: SaveStatus): void =>
    state.setState(({ open }) => ({ open: open && { ...open, save } }));

  const saveNewest = async (progress: StoreApi<Progress>): Promise<void> => {
    const plan = state.getState().open?.plan;
    if (plan === undefined) return;
    const savedAt = now();
    const { saved } = progress.getState();
    const result = await storage.save({ plan, saved, savedAt });
    if (current.getState().progress !== progress) return;
    if (!result.ok) {
      progress.setState({ saving: null });
      return setSave({ kind: "failed", failure: result });
    }
    progress.setState({ saved: result.saved, savedPlan: plan });
    if (state.getState().open?.plan !== plan) return saveNewest(progress);
    progress.setState({ saving: null });
    return setSave({ kind: "saved", savedAt });
  };

  const hasUnsavedChanges = (): boolean => {
    const { open } = state.getState();
    const { savedPlan } = current.getState().progress.getState();
    return open !== null && open.plan !== savedPlan;
  };

  const waitForSave = (): Promise<void> =>
    current.getState().progress.getState().saving ?? Promise.resolve();

  const startSave = (): void => {
    const { progress } = current.getState();
    if (progress.getState().saving !== null || !hasUnsavedChanges()) return;
    if (state.getState().open?.save.kind !== "saving") {
      setSave({ kind: "saving" });
    }
    progress.setState({ saving: saveNewest(progress) });
  };

  const settle = (): Promise<void> => {
    startSave();
    return waitForSave();
  };

  return {
    state,
    show: (next) => {
      current.setState({
        progress: createStore<Progress>(() => ({
          saved: next?.stored?.saved ?? null,
          savedPlan: next?.stored ? next.plan : null,
          saving: null,
        })),
      });
      if (next === null) return state.setState({ open: null });
      const { stored, ...project } = next;
      return state.setState({
        open: {
          ...project,
          save:
            stored === null
              ? { kind: "saving" }
              : { kind: "saved", savedAt: stored.savedAt },
        },
      });
    },
    change: (plan, issues) => {
      state.setState(({ open }) => ({
        open: open && { ...open, plan, issues, save: { kind: "saving" } },
      }));
      startSave();
    },
    hasUnsavedChanges,
    settle,
    waitForSave,
    lastSaved: () => current.getState().progress.getState().saved,
  };
};
