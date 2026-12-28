import type { StorageFailure } from "./PlanStorage";

/** The database of the new plans. `storagemaxxing-db` belongs to the old app. */
const DATABASE_NAME = "storagemaxxing-plans";
const DATABASE_VERSION = 1;

/** One record for each project. The key is the project ID. */
const PLANS = "plans";
/** One record for each event. The key is `[projectId, sequence]`. */
const EVENTS = "events";

/** The parts of the browser that the storage uses. */
export type IndexedDbApi = {
  readonly indexedDB?: IDBFactory;
  readonly IDBKeyRange?: typeof IDBKeyRange;
};

type OpenResult =
  { readonly ok: true; readonly db: IDBDatabase } | StorageFailure;

const nameOf = (error: unknown): string =>
  error instanceof Error ? error.name : "";

const toFailure = (error: unknown): StorageFailure => {
  switch (nameOf(error)) {
    case "QuotaExceededError":
      return { ok: false, reason: "quota-exceeded" };
    case "VersionError":
      return { ok: false, reason: "newer-database" };
    // Firefox gives the second one for a profile that does not permit storage.
    case "SecurityError":
    case "InvalidStateError":
      return { ok: false, reason: "unavailable" };
    default:
      return {
        ok: false,
        reason: "storage-failed",
        message: error instanceof Error ? error.message : String(error),
      };
  }
};

export const resultOf = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error));
  });

/** Wait for requests that have no result. */
export const allDone = (requests: readonly IDBRequest[]): Promise<void> =>
  Promise.all(requests.map(resultOf)).then(() => undefined);

const createStores = (db: IDBDatabase): readonly IDBObjectStore[] =>
  [PLANS, EVENTS].map((name) => db.createObjectStore(name));

const openDatabase = (factory: IDBFactory): Promise<OpenResult> =>
  new Promise((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, DATABASE_VERSION);
    request.addEventListener("upgradeneeded", () =>
      createStores(request.result),
    );
    request.addEventListener("blocked", () => {
      // The request can still complete later, when no one waits for it.
      request.addEventListener("success", () => request.result.close());
      resolve({ ok: false, reason: "blocked" });
    });
    request.addEventListener("success", () =>
      resolve({ ok: true, db: request.result }),
    );
    request.addEventListener("error", () => reject(request.error));
  });

const completed = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve());
    transaction.addEventListener("abort", () =>
      reject(transaction.error ?? new Error("The transaction was stopped")),
    );
  });

/** Stop a transaction. One that has ended already cannot be stopped. */
const stop = (transaction: IDBTransaction): void => {
  try {
    transaction.abort();
  } catch {
    return;
  }
};

/** What an operation can do in its transaction. */
export type PlanTransaction = {
  readonly plans: IDBObjectStore;
  readonly events: IDBObjectStore;
  readonly ranges: typeof IDBKeyRange;
};

type Work<T> = (transaction: PlanTransaction) => Promise<T>;

const inTransaction = async <T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  ranges: typeof IDBKeyRange,
  work: Work<T>,
): Promise<T> => {
  const transaction = db.transaction([PLANS, EVENTS], mode);
  const [result] = await Promise.all([
    work({
      plans: transaction.objectStore(PLANS),
      events: transaction.objectStore(EVENTS),
      ranges,
    }).catch((error: unknown) => {
      stop(transaction);
      return Promise.reject(error);
    }),
    completed(transaction),
  ]);
  return result;
};

/**
 * Do `work` in one transaction: all of it is saved, or nothing. The database
 * is open only for this time, so that a tab does not block a later upgrade.
 */
export const withPlanDatabase = async <T>(
  api: IndexedDbApi,
  mode: IDBTransactionMode,
  work: Work<T>,
): Promise<T | StorageFailure> => {
  try {
    const { indexedDB: factory, IDBKeyRange: ranges } = api;
    if (factory === undefined || ranges === undefined) {
      return { ok: false, reason: "unavailable" };
    }
    const opened = await openDatabase(factory);
    if (!opened.ok) return opened;
    return await inTransaction(opened.db, mode, ranges, work).finally(() =>
      opened.db.close(),
    );
  } catch (error) {
    return toFailure(error);
  }
};
