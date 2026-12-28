import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { MAX_HISTORY_EVENTS } from "@storagemaxxing/domain/History";
import { eventId, projectId } from "@storagemaxxing/domain/Ids";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { createIndexedDbPlanStorage } from "../src/IndexedDbPlanStorage";
import {
  addDrawer,
  createNamed,
  dump,
  editRecord,
  eventKeys,
  newBrowser,
  openPlan,
  openTab,
  PLAN_DATABASE,
  rename,
  withDatabase,
} from "./plan-fixtures";

afterEach(() => mock.restore());

const nameOf = (tab: Parameters<typeof openPlan>[0]) =>
  openPlan(tab)?.project.name;

/** A saved project with the names One, Two, and Three in its history. */
const savedHome = async () => {
  const browser = newBrowser();
  const tab = openTab(browser);
  const id = await createNamed(tab, "Home");
  ["One", "Two", "Three"].forEach((name) =>
    tab.actions.runCommand(rename(name)),
  );
  await tab.actions.saveNow();
  return { browser, tab, id };
};

describe("a save and a load in a new store", () => {
  test("keep the snapshot, the events, and the cursor", async () => {
    const browser = newBrowser();
    const first = openTab(browser);
    const id = await createNamed(first, "Home");
    first.actions.runCommand(addDrawer("Top"));
    first.actions.runCommand(rename("Kitchen"));
    first.actions.runCommand(rename("Garage"));
    first.actions.undo();
    await first.actions.saveNow();
    const before = openPlan(first);

    const second = openTab(browser, "next");
    expect(await second.actions.openProject(id)).toEqual({
      ok: true,
      projectId: id,
      issues: [],
      historyStatus: { kind: "complete" },
    });
    expect(openPlan(second)).toEqual(before);
    expect(openPlan(second)?.history.events).toHaveLength(3);
    expect(openPlan(second)?.history.cursor).toBe(2);
    expect(openPlan(second)?.project.surfaces[0].layout.placements).not.toEqual(
      [],
    );

    expect(second.actions.redo().kind).toBe("changed");
    expect(nameOf(second)).toBe("Garage");
    second.actions.undo();
    second.actions.undo();
    second.actions.undo();
    expect(openPlan(second)?.project).toMatchObject({
      name: "Home",
      surfaces: [],
    });
    expect(second.actions.undo()).toEqual({
      kind: "unchanged",
      reason: "nothing-to-undo",
    });
  });

  test("keep a jump to an event", async () => {
    const { browser, tab, id } = await savedHome();
    expect(tab.actions.jumpToEvent(eventId("tab-e1")).kind).toBe("changed");
    await tab.actions.saveNow();
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(nameOf(next)).toBe("One");
    expect(openPlan(next)?.history.cursor).toBe(1);
  });

  test("quick commands end with the last state", async () => {
    const browser = newBrowser();
    const tab = openTab(browser);
    const id = await createNamed(tab, "Home");
    tab.actions.runCommand(rename("First"));
    // The first save is in progress when these commands arrive.
    await Promise.resolve();
    Array.from({ length: 20 }, (_, i) =>
      tab.actions.runCommand(rename(`Name ${i}`)),
    );
    expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(nameOf(next)).toBe("Name 19");
    expect(openPlan(next)).toEqual(openPlan(tab));
  });

  test("a save starts without a request of the caller", async () => {
    const browser = newBrowser();
    const tab = openTab(browser);
    const id = await createNamed(tab, "Home");
    const saved = new Promise((resolve) =>
      tab.state.subscribe(
        ({ open }) => open?.save.kind === "saved" && resolve(open.save),
      ),
    );
    tab.actions.runCommand(rename("Kitchen"));
    expect(tab.state.getState().open?.save).toEqual({ kind: "saving" });
    await saved;
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(nameOf(next)).toBe("Kitchen");
  });
});

describe("event records", () => {
  test("one command writes its event and not the full history", async () => {
    const { tab } = await savedHome();
    const put = spyOn(IDBObjectStore.prototype, "put");
    tab.actions.runCommand(rename("Four"));
    await tab.actions.saveNow();
    expect(put).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(put.mock.calls)).not.toContain("Two");

    put.mockClear();
    tab.actions.undo();
    await tab.actions.saveNow();
    expect(put).toHaveBeenCalledTimes(1);
  });

  test("a dropped undone tail leaves no record", async () => {
    const { browser, tab, id } = await savedHome();
    expect(await eventKeys(browser)).toHaveLength(3);
    tab.actions.undo();
    tab.actions.undo();
    await tab.actions.saveNow();
    expect(await eventKeys(browser)).toHaveLength(3);
    tab.actions.runCommand(rename("Other"));
    await tab.actions.saveNow();
    expect(await eventKeys(browser)).toHaveLength(2);
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(openPlan(next)).toEqual(openPlan(tab));
    expect(JSON.stringify(await dump(browser))).not.toContain("Three");
  });

  test("a change after all events are undone replaces them", async () => {
    const { browser, tab, id } = await savedHome();
    tab.actions.undo();
    tab.actions.undo();
    tab.actions.undo();
    tab.actions.runCommand(rename("Other"));
    await tab.actions.saveNow();
    expect(await eventKeys(browser)).toHaveLength(1);
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(openPlan(next)).toEqual(openPlan(tab));
  });

  test("the cap of 200 leaves no old record, also after a load", async () => {
    const browser = newBrowser();
    const tab = openTab(browser);
    const id = await createNamed(tab, "Home");
    const steps = Array.from({ length: MAX_HISTORY_EVENTS + 2 }, (_, i) => i);
    await steps.reduce(async (previous, step) => {
      await previous;
      tab.actions.runCommand(rename(`Name ${step}`));
      // Save each command alone near the cap.
      if (step > MAX_HISTORY_EVENTS - 3) await tab.actions.saveNow();
    }, Promise.resolve());
    expect(await eventKeys(browser)).toHaveLength(MAX_HISTORY_EVENTS);

    const next = openTab(browser, "next");
    await next.actions.openProject(id);
    expect(openPlan(next)).toEqual(openPlan(tab));
    next.actions.runCommand(rename("Last"));
    await next.actions.saveNow();
    expect(await eventKeys(browser)).toHaveLength(MAX_HISTORY_EVENTS);
    const last = openTab(browser);
    await last.actions.openProject(id);
    expect(openPlan(last)).toEqual(openPlan(next));
    expect(openPlan(last)?.history.events[0].id).toBe(eventId("tab-e4"));
  });

  test("events of another project stay", async () => {
    const { browser, tab, id } = await savedHome();
    // An ID that starts with the other ID.
    await createNamed(tab, "Office");
    tab.actions.runCommand(rename("Office 2"));
    await tab.actions.saveNow();
    await tab.actions.deleteProject(projectId("tab-p2"));
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(openPlan(next)?.history.events).toHaveLength(3);
    expect(await eventKeys(browser)).toHaveLength(3);
  });
});

describe("a save that fails", () => {
  /** Stop the transaction after its first `count` writes. */
  const stopAfter = (count: number, error?: Error) => {
    const original = IDBObjectStore.prototype.put;
    const put = spyOn(IDBObjectStore.prototype, "put");
    return put.mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<typeof original>
    ) {
      if (put.mock.calls.length > count) {
        if (error !== undefined) throw error;
        this.transaction.abort();
      }
      return original.apply(this, args);
    });
  };

  test("an interrupted transaction leaves the old plan", async () => {
    const { browser, tab, id } = await savedHome();
    const before = await dump(browser);
    const old = openPlan(tab);
    const put = stopAfter(1);
    tab.actions.runCommand(rename("Four"));
    expect(await tab.actions.saveNow()).toMatchObject({
      kind: "failed",
      failure: { ok: false, reason: "storage-failed" },
    });
    expect(put).toHaveBeenCalled();
    put.mockRestore();
    expect(await dump(browser)).toEqual(before);
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(openPlan(next)).toEqual(old);

    // The plan in memory is not lost, and a later save writes it.
    expect(nameOf(tab)).toBe("Four");
    expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });
    await next.actions.openProject(id);
    expect(openPlan(next)).toEqual(openPlan(tab));
  });

  test("a full disk is a typed failure and rolls back", async () => {
    const { browser, tab } = await savedHome();
    const before = await dump(browser);
    const put = stopAfter(1, new DOMException("full", "QuotaExceededError"));
    tab.actions.runCommand(rename("Four"));
    tab.actions.runCommand(rename("Five"));
    expect(await tab.actions.saveNow()).toEqual({
      kind: "failed",
      failure: { ok: false, reason: "quota-exceeded" },
    });
    put.mockRestore();
    expect(await dump(browser)).toEqual(before);
    tab.actions.runCommand(rename("Six"));
    await tab.actions.saveNow();
    expect(await eventKeys(browser)).toHaveLength(6);
  });

  test("a project does not close or change while it is not saved", async () => {
    const { tab, id } = await savedHome();
    const put = stopAfter(0, new DOMException("full", "QuotaExceededError"));
    tab.actions.runCommand(rename("Four"));
    const unsaved = { ok: false, reason: "unsaved-changes" } as const;
    expect(await tab.actions.openProject(id)).toEqual(unsaved);
    expect(await tab.actions.createProject({ name: "B" })).toEqual(unsaved);
    expect(await tab.actions.closeProject()).toEqual(unsaved);
    expect(nameOf(tab)).toBe("Four");
    put.mockRestore();
    expect(await tab.actions.closeProject()).toEqual({ ok: true });
    await tab.actions.openProject(id);
    expect(nameOf(tab)).toBe("Four");
  });

  test("a caller can discard the changes that are not saved", async () => {
    const { tab, id } = await savedHome();
    const put = stopAfter(0, new DOMException("full", "QuotaExceededError"));
    tab.actions.runCommand(rename("Four"));
    expect(await tab.actions.closeProject({ discardUnsaved: true })).toEqual({
      ok: true,
    });
    put.mockRestore();
    await tab.actions.openProject(id);
    expect(nameOf(tab)).toBe("Three");
  });
});

describe("without a usable database", () => {
  test("the user can plan, and each failure is typed", async () => {
    const tab = openTab({});
    const id = await createNamed(tab, "Home");
    const failure = { ok: false, reason: "unavailable" } as const;
    expect(tab.actions.runCommand(rename("Kitchen")).kind).toBe("changed");
    expect(await tab.actions.saveNow()).toEqual({ kind: "failed", failure });
    expect(nameOf(tab)).toBe("Kitchen");
    expect(await tab.actions.listProjects()).toEqual(failure);
    expect(await tab.actions.deleteProject(id)).toEqual(failure);
    expect(await openTab({}).actions.openProject(id)).toEqual(failure);
  });

  test("a database of a newer app is not changed", async () => {
    const browser = newBrowser();
    await new Promise((resolve) => {
      const request = browser.indexedDB.open(PLAN_DATABASE, 99);
      request.addEventListener("success", () =>
        resolve(request.result.close()),
      );
    });
    expect(await openTab(browser).actions.listProjects()).toEqual({
      ok: false,
      reason: "newer-database",
    });
  });

  test("an open that another tab blocks is a typed failure", async () => {
    const browser = newBrowser();
    const request = Object.assign(new EventTarget(), {
      result: { close: mock(() => {}) },
    });
    const storage = createIndexedDbPlanStorage({
      ...browser,
      indexedDB: { open: () => request } as unknown as IDBFactory,
    });
    const listed = storage.list();
    request.dispatchEvent(new Event("blocked"));
    expect(await listed).toEqual({ ok: false, reason: "blocked" });
    request.dispatchEvent(new Event("success"));
    expect(request.result.close).toHaveBeenCalled();
  });
});

describe("the project list", () => {
  test("shows each project, the newest first", async () => {
    const { browser, tab, id } = await savedHome();
    const office = await createNamed(tab, "Office");
    const list = await openTab(browser).actions.listProjects();
    expect(
      list.ok &&
        list.projects.map((item) =>
          item.status === "readable"
            ? [item.project.id, item.project.name, item.issues]
            : item,
        ),
    ).toEqual([
      [office, "Office", []],
      [id, "Three", []],
    ]);
  });

  test("a deleted project is gone, with its events", async () => {
    const { browser, tab, id } = await savedHome();
    expect(await tab.actions.deleteProject(id)).toEqual({ ok: true });
    expect(tab.state.getState().open).toBeNull();
    expect(await dump(browser)).toEqual([
      { store: "events", keys: [], values: [] },
      { store: "plans", keys: [], values: [] },
    ]);
    expect(await tab.actions.openProject(id)).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(await tab.actions.deleteProject(id)).toEqual({
      ok: false,
      reason: "not-found",
    });
  });

  test("a failed delete keeps the project open", async () => {
    const { tab, id } = await savedHome();
    spyOn(IDBObjectStore.prototype, "delete").mockImplementation(() => {
      throw new DOMException("no", "UnknownError");
    });
    expect(await tab.actions.deleteProject(id)).toMatchObject({ ok: false });
    expect(nameOf(tab)).toBe("Three");
  });
});

describe("a plan that cannot be read", () => {
  const damages = [
    {
      title: "a newer schema version",
      edit: (record: object) => ({ ...record, schemaVersion: 99 }),
      error: "newer-version",
      name: "Three",
    },
    {
      title: "text that is not JSON",
      edit: (record: { readonly plan: string }) => ({
        ...record,
        plan: record.plan.slice(1),
      }),
      error: "invalid-json",
      name: null,
    },
    {
      title: "an unknown field",
      edit: (record: { readonly plan: string }) => ({
        ...record,
        plan: JSON.stringify({ ...JSON.parse(record.plan), later: 1 }),
      }),
      error: "invalid-plan",
      name: "Three",
    },
    {
      title: "the plan of another project",
      edit: (record: { readonly plan: string }) => ({
        ...record,
        plan: JSON.stringify({ ...JSON.parse(record.plan), id: "other" }),
      }),
      error: "invalid-document",
      name: "Three",
    },
    {
      title: "a record of an unknown form",
      edit: () => 42,
      error: "invalid-document",
      name: null,
    },
  ] as const;

  test.each(damages)(
    "$title: is listed and never overwritten",
    async ({ edit, error, name }) => {
      const { browser, tab, id } = await savedHome();
      await editRecord(browser, { store: "plans", key: id }, edit);
      const before = await dump(browser);
      const next = openTab(browser, "next");
      expect(await next.actions.openProject(id)).toEqual({
        ok: false,
        reason: "unreadable",
        error,
      });
      expect(await next.actions.listProjects()).toMatchObject({
        ok: true,
        projects: [{ status: "unreadable", id, name, error }],
      });

      // The tab that has it open since before the damage.
      tab.actions.runCommand(rename("Four"));
      expect(await tab.actions.saveNow()).toEqual({
        kind: "failed",
        failure: { ok: false, reason: "unreadable", error },
      });

      // A new project with the same ID.
      const file = tab.actions.exportSaveFile();
      if (!file.ok) throw new Error(file.reason);
      const ready = await next.actions.prepareImport({
        kind: "save-file",
        json: file.json,
      });
      if (!ready.ok) throw new Error(ready.reason);
      expect(ready.prepared.options).toEqual([{ kind: "create" }]);
      expect(
        await next.actions.importPlan(ready.prepared, {
          kind: "update",
          targetId: id,
        }),
      ).toEqual({ ok: false, reason: "unknown-target" });
      expect(
        await next.actions.importPlan(ready.prepared, { kind: "create" }),
      ).toMatchObject({ ok: true, projectId: "next-p1" });

      // An ID generator that gives the same ID again.
      expect(
        await openTab(browser).actions.createProject({ name: "New" }),
      ).toEqual({ ok: false, reason: "id-in-use" });

      const plans = (list: typeof before) =>
        list.find((item) => item.store === "plans");
      const after = plans(await dump(browser));
      expect(after?.keys).toEqual(["next-p1", id]);
      expect(after?.values[1]).toEqual(plans(before)?.values[0]);
    },
  );
});

describe("a damaged history", () => {
  const cases = [
    {
      title: "an event that is not JSON",
      store: "events",
      edit: () => "{",
      reason: "unreadable-events",
    },
    {
      title: "an event with an unknown field",
      store: "events",
      edit: (event: string) =>
        JSON.stringify({ ...JSON.parse(event), later: 1 }),
      reason: "unreadable-events",
    },
    {
      title: "a cursor out of range",
      store: "plans",
      edit: (record: { readonly history: object }) => ({
        ...record,
        history: { ...record.history, cursor: 9 },
      }),
      reason: "invalid-cursor",
    },
    {
      title: "a missing event",
      store: "plans",
      edit: (record: { readonly history: object }) => ({
        ...record,
        history: { ...record.history, eventCount: 4 },
      }),
      reason: "unreadable-events",
    },
    {
      title: "no history data",
      store: "plans",
      edit: ({ history: _history, ...record }: { readonly history: object }) =>
        record,
      reason: "unreadable-events",
    },
  ] as const;

  test.each(cases)(
    "$title: the plan loads with an empty history",
    async ({ store, edit, reason }) => {
      const { browser, id } = await savedHome();
      const key = store === "plans" ? id : [id, 1];
      await editRecord(browser, { store, key }, edit);
      const next = openTab(browser, "next");
      const historyStatus = { kind: "dropped", reason } as const;
      expect(await next.actions.openProject(id)).toEqual({
        ok: true,
        projectId: id,
        issues: [],
        historyStatus,
      });
      expect(next.state.getState().open).toMatchObject({
        plan: {
          project: { name: "Three" },
          history: { events: [], cursor: 0 },
        },
        historyStatus,
      });

      next.actions.runCommand(rename("Four"));
      await next.actions.saveNow();
      const last = openTab(browser);
      await last.actions.openProject(id);
      expect(openPlan(last)).toEqual(openPlan(next));
      expect(await eventKeys(browser)).toHaveLength(1);
    },
  );
});

describe("two tabs", () => {
  test("a conflict is reported and loses no data", async () => {
    const { browser, tab, id } = await savedHome();
    const other = openTab(browser, "other");
    await other.actions.openProject(id);
    other.actions.runCommand(rename("Newer"));
    await other.actions.saveNow();
    const newer = await dump(browser);

    tab.actions.runCommand(rename("Mine"));
    const conflict = {
      kind: "failed",
      failure: { ok: false, reason: "conflict" },
    } as const;
    expect(await tab.actions.saveNow()).toEqual(conflict);
    tab.actions.undo();
    expect(await tab.actions.saveNow()).toEqual(conflict);
    tab.actions.redo();
    await tab.actions.saveNow();
    expect(await dump(browser)).toEqual(newer);
    expect(nameOf(tab)).toBe("Mine");

    // The user keeps both: save a copy, then open it.
    const file = tab.actions.exportSaveFile();
    const ready =
      file.ok &&
      (await tab.actions.prepareImport({ kind: "save-file", json: file.json }));
    if (!ready || !ready.ok) throw new Error("not prepared");
    const copy = await tab.actions.importPlan(ready.prepared, {
      kind: "create",
    });
    if (!copy.ok) throw new Error(copy.reason);
    await tab.actions.closeProject({ discardUnsaved: true });
    await tab.actions.openProject(copy.projectId);
    expect(nameOf(tab)).toBe("Mine");
    await tab.actions.openProject(id);
    expect(nameOf(tab)).toBe("Newer");
  });

  test("a save at the same time gives one winner", async () => {
    const { browser, tab, id } = await savedHome();
    const other = openTab(browser, "other");
    await other.actions.openProject(id);
    tab.actions.runCommand(rename("Mine"));
    other.actions.runCommand(rename("Theirs"));
    const kinds = await Promise.all([
      tab.actions.saveNow(),
      other.actions.saveNow(),
    ]);
    expect(kinds.map((status) => status?.kind)).toEqual(["saved", "failed"]);
    const next = openTab(browser);
    await next.actions.openProject(id);
    expect(openPlan(next)).toEqual(openPlan(tab));
  });

  test("a save does not bring a deleted project back", async () => {
    const { browser, tab, id } = await savedHome();
    await openTab(browser).actions.deleteProject(id);
    tab.actions.runCommand(rename("Four"));
    expect(await tab.actions.saveNow()).toEqual({
      kind: "failed",
      failure: { ok: false, reason: "not-found" },
    });
    expect(await tab.actions.listProjects()).toEqual({
      ok: true,
      projects: [],
    });
    expect(nameOf(tab)).toBe("Four");
  });
});

test("the data of the old app stays as it is", async () => {
  const old = "storagemaxxing-db";
  const browser = newBrowser();
  await new Promise<void>((resolve) => {
    const request = browser.indexedDB.open(old, 1);
    request.addEventListener("upgradeneeded", () =>
      request.result
        .createObjectStore("keyval")
        .put('{"state":{"spaces":[1]}}', "storagemaxxing-storage"),
    );
    request.addEventListener("success", () => resolve(request.result.close()));
  });
  const before = await dump(browser, old);
  const opened = spyOn(IDBFactory.prototype, "open");
  const tab = openTab(browser);
  const id = await createNamed(tab, "Home");
  tab.actions.runCommand(addDrawer("Top"));
  tab.actions.undo();
  const file = tab.actions.exportSaveFile();
  const ready =
    file.ok &&
    (await tab.actions.prepareImport({ kind: "save-file", json: file.json }));
  if (!ready || !ready.ok) throw new Error("not prepared");
  await tab.actions.importPlan(ready.prepared, { kind: "create" });
  await tab.actions.importPlan(ready.prepared, {
    kind: "update",
    targetId: id,
  });
  await tab.actions.listProjects();
  await tab.actions.closeProject();
  await tab.actions.openProject(id);
  await tab.actions.deleteProject(id);
  expect(new Set(opened.mock.calls.map(([name]) => name))).toEqual(
    new Set([PLAN_DATABASE]),
  );
  opened.mockRestore();
  expect(before[0].values).toEqual(['{"state":{"spaces":[1]}}']);
  expect(await dump(browser, old)).toEqual(before);
  expect(
    (await browser.indexedDB.databases()).map(({ version }) => version),
  ).toEqual([1, 1]);
  expect(
    await withDatabase(browser, old, (db) =>
      Promise.resolve([...db.objectStoreNames]),
    ),
  ).toEqual(["keyval"]);
});
