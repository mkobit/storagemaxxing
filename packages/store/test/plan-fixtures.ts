import {
  BUILTIN_GRID_TILES,
  BUILTIN_GRIDS,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "@storagemaxxing/catalog/builtinCatalog";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import { eventId, projectId, type ProjectId } from "@storagemaxxing/domain/Ids";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { createStore } from "zustand/vanilla";
import { createIndexedDbPlanStorage } from "../src/IndexedDbPlanStorage";
import type { IndexedDbApi } from "../src/planDatabase";
import type { PlanEnvironment } from "../src/planEnvironment";
import type { PlanStorage } from "../src/PlanStorage";
import { createPlanStore, type PlanStore } from "../src/PlanStore";

export const PLAN_DATABASE = "storagemaxxing-plans";

export const CATALOG = {
  systems: BUILTIN_SYSTEMS,
  grids: BUILTIN_GRIDS,
  parts: BUILTIN_PARTS,
  gridTiles: BUILTIN_GRID_TILES,
};

/** A browser profile without data. */
export const newBrowser = (): IndexedDbApi & {
  readonly indexedDB: IDBFactory;
} => ({ indexedDB: new IDBFactory(), IDBKeyRange });

const counter = (): (() => number) => {
  const count = createStore(() => ({ value: 0 }));
  return () => {
    const value = count.getState().value + 1;
    count.setState({ value });
    return value;
  };
};

/** IDs `tab-e1`, `tab-e2`, and a clock that adds one minute at each read. */
const testEnvironment = (tab: string): PlanEnvironment => {
  const events = counter();
  const projects = counter();
  const seeds = counter();
  const minutes = counter();
  return {
    newEventId: () => eventId(`${tab}-e${events()}`),
    newProjectId: () => projectId(`${tab}-p${projects()}`),
    newIdSeed: () => `${tab}${seeds()}`,
    now: () =>
      new Date(Date.UTC(2026, 11, 28) + minutes() * 60_000).toISOString(),
  };
};

/** One tab of the app: a store instance on the data of a browser. */
export const openTab = (
  browser: IndexedDbApi,
  name = "tab",
  storage: PlanStorage = createIndexedDbPlanStorage(browser),
): PlanStore =>
  createPlanStore({
    storage,
    environment: testEnvironment(name),
    view: { catalog: CATALOG },
  });

export const rename = (name: string): PlanCommand => ({
  kind: "renameProject",
  name,
});

export const addDrawer = (name: string): PlanCommand => ({
  kind: "addSpace",
  name,
  spaceKind: "drawer",
  spaceType: {
    kind: "new",
    size: {
      width: mmToUm(130),
      depth: mmToUm(90),
      usableHeight: mmToUm(60),
    },
  },
});

/** Make a project and give its ID. */
export const createNamed = async (
  tab: PlanStore,
  name: string,
): Promise<ProjectId> => {
  const created = await tab.actions.createProject({ name });
  return created.ok
    ? created.projectId
    : Promise.reject(new Error(JSON.stringify(created)));
};

export const openPlan = (tab: PlanStore) => {
  const { open } = tab.state.getState();
  return open === null ? null : open.plan;
};

const settled = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error));
  });

type Dump = readonly {
  readonly store: string;
  readonly keys: readonly unknown[];
  readonly values: readonly unknown[];
}[];

/** Use a database directly, as another program would. */
export const withDatabase = async <T>(
  browser: { readonly indexedDB: IDBFactory },
  name: string,
  read: (db: IDBDatabase) => Promise<T>,
): Promise<T> => {
  const db = await settled(browser.indexedDB.open(name));
  const result = await read(db);
  db.close();
  return result;
};

/** All the data of a database. */
export const dump = (
  browser: { readonly indexedDB: IDBFactory },
  name = PLAN_DATABASE,
): Promise<Dump> =>
  withDatabase(browser, name, (db) =>
    Promise.all(
      [...db.objectStoreNames].map(async (store) => {
        const objects = db.transaction(store).objectStore(store);
        const [keys, values] = await Promise.all([
          settled(objects.getAllKeys()),
          settled(objects.getAll()),
        ]);
        return { store, keys, values };
      }),
    ),
  );

/** Change one saved record, for example to damage it. */
export const editRecord = (
  browser: { readonly indexedDB: IDBFactory },
  at: { readonly store: "plans" | "events"; readonly key: IDBValidKey },
  edit: (value: any) => unknown, // eslint-disable-line @typescript-eslint/no-explicit-any -- the test damages a record of any form
): Promise<unknown> =>
  withDatabase(browser, PLAN_DATABASE, async (db) => {
    const objects = db.transaction(at.store, "readwrite").objectStore(at.store);
    return settled(
      objects.put(edit(await settled(objects.get(at.key))), at.key),
    );
  });

/** The keys of the saved events, in order. */
export const eventKeys = async (browser: {
  readonly indexedDB: IDBFactory;
}): Promise<readonly unknown[]> =>
  (await dump(browser)).find((item) => item.store === "events")?.keys ?? [];
