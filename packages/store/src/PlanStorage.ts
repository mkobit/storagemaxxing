import type { Plan } from "@storagemaxxing/commands/Plan";
import type { Event } from "@storagemaxxing/domain/Event";
import type { ProjectId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { ProjectIssue } from "@storagemaxxing/domain/ProjectValidation";
import type { PlanReadError } from "@storagemaxxing/project-file/PlanDocument";
import type { HistoryStatus } from "@storagemaxxing/project-file/SaveFile";

/** The database did not do the operation. No data changed. */
export type StorageFailure = { readonly ok: false } & (
  | {
      /**
       * `unavailable`: the browser has no IndexedDB, or refuses access to it.
       * `blocked`: an old tab prevents the upgrade of the database.
       * `newer-database`: a newer version of the app made the database.
       */
      readonly reason:
        "unavailable" | "blocked" | "newer-database" | "quota-exceeded";
    }
  | { readonly reason: "storage-failed"; readonly message: string }
);

/** The saved plan cannot be read. It stays in the database as it is. */
export type UnreadablePlan = {
  readonly ok: false;
  readonly reason: "unreadable";
  readonly error: PlanReadError;
};

type ProjectNotFound = {
  readonly ok: false;
  readonly reason: "not-found";
};

/**
 * What the database has for a plan, as far as this tab knows. A save gives it
 * back, so that the storage can find what changed and what another tab wrote.
 */
export type SavedPlan = {
  /** Adds one at each save of the project. */
  readonly revision: number;
  readonly schemaVersion: number;
  readonly planText: string;
  /** These objects are saved, one after the other, from `firstSequence`. */
  readonly events: readonly Event[];
  readonly firstSequence: number;
};

export type LoadedPlan = {
  readonly ok: true;
  readonly plan: Plan;
  readonly saved: SavedPlan;
  readonly savedAt: string;
  readonly historyStatus: HistoryStatus;
  /** Empty when the project is consistent. */
  readonly issues: readonly ProjectIssue[];
};

export type LoadResult =
  LoadedPlan | ProjectNotFound | UnreadablePlan | StorageFailure;

export type SaveRequest = {
  readonly plan: Plan;
  /** `null` for a project that must not be in the database yet. */
  readonly saved: SavedPlan | null;
  /** ISO 8601. */
  readonly savedAt: string;
};

export type SaveFailure =
  | StorageFailure
  | UnreadablePlan
  /** Another tab deleted the project. */
  | ProjectNotFound
  | {
      /**
       * `conflict`: another tab saved this project after this tab read it.
       * `id-in-use`: a new project has the ID of a saved project.
       * `invalid-data`: a load could not read this plan back.
       */
      readonly ok: false;
      readonly reason: "conflict" | "id-in-use" | "invalid-data";
    };

export type SaveResult =
  { readonly ok: true; readonly saved: SavedPlan } | SaveFailure;

export type ListedProject =
  | {
      readonly status: "readable";
      readonly project: Project;
      readonly issues: readonly ProjectIssue[];
      readonly revision: number;
      readonly savedAt: string;
    }
  | {
      readonly status: "unreadable";
      readonly id: ProjectId;
      /** The name, if the damaged data still shows it. */
      readonly name: string | null;
      readonly savedAt: string | null;
      readonly error: PlanReadError;
    };

export type ListResult =
  | {
      readonly ok: true;
      /** The newest save first. */
      readonly projects: readonly ListedProject[];
    }
  | StorageFailure;

export type RemoveResult =
  { readonly ok: true } | ProjectNotFound | StorageFailure;

/** Where the plans are. No operation throws or rejects. */
export type PlanStorage = {
  readonly list: () => Promise<ListResult>;
  readonly load: (id: ProjectId) => Promise<LoadResult>;
  /**
   * Write the plan and the events that changed since `saved`, or nothing. It
   * does not write over data that is not the data of `saved`.
   */
  readonly save: (request: SaveRequest) => Promise<SaveResult>;
  readonly remove: (id: ProjectId) => Promise<RemoveResult>;
};
