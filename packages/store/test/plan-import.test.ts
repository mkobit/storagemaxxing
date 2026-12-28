import { describe, expect, test } from "bun:test";
import { eventId, projectId } from "@storagemaxxing/domain/Ids";
import { encodeSharePayload } from "@storagemaxxing/project-file/ShareLink";
import type { PlanStore } from "../src/PlanStore";
import {
  addDrawer,
  createNamed,
  dump,
  eventKeys,
  newBrowser,
  openPlan,
  openTab,
  rename,
} from "./plan-fixtures";

const HOME = projectId("tab-p1");
const OFFICE = projectId("tab-p2");

const exported = (tab: PlanStore): string => {
  const file = tab.actions.exportSaveFile();
  if (!file.ok) throw new Error(file.reason);
  return file.json;
};

const prepare = async (tab: PlanStore, json: string) => {
  const ready = await tab.actions.prepareImport({ kind: "save-file", json });
  if (!ready.ok) throw new Error(ready.reason);
  return ready.prepared;
};

/** The projects Home and Office, and an old save file of Home. */
const twoProjects = async () => {
  const browser = newBrowser();
  const tab = openTab(browser);
  await createNamed(tab, "Home");
  tab.actions.runCommand(addDrawer("Top"));
  tab.actions.runCommand({
    kind: "addRule",
    scope: { kind: "project", projectId: HOME },
    strength: "hard",
    rule: { kind: "allowedSystems", systemIds: [] },
  });
  const old = exported(tab);
  const oldPlan = openPlan(tab);
  tab.actions.runCommand(rename("Home 2"));
  await createNamed(tab, "Office");
  tab.actions.runCommand(rename("Office 2"));
  await tab.actions.closeProject();
  return { browser, tab, old, oldPlan };
};

const planIn = async (tab: PlanStore, id: typeof HOME) => {
  await tab.actions.openProject(id);
  const plan = openPlan(tab);
  await tab.actions.closeProject();
  return plan;
};

describe("an import of a save file", () => {
  test("offers a new project and each saved project", async () => {
    const { tab, old } = await twoProjects();
    expect((await prepare(tab, old)).options).toMatchObject([
      { kind: "create" },
      { kind: "update", targetId: HOME, match: "same-id", identical: false },
      { kind: "update", targetId: OFFICE, match: "none" },
    ]);
  });

  test("as a new project keeps all other projects", async () => {
    const { tab, old } = await twoProjects();
    const [home, office] = [await planIn(tab, HOME), await planIn(tab, OFFICE)];
    const result = await tab.actions.importPlan(await prepare(tab, old), {
      kind: "create",
    });
    const copy = projectId("tab-p3");
    expect(result).toEqual({
      ok: true,
      projectId: copy,
      historyStatus: { kind: "dropped", reason: "project-id-changed" },
    });
    expect(await planIn(tab, HOME)).toEqual(home);
    expect(await planIn(tab, OFFICE)).toEqual(office);
    expect(await planIn(tab, copy)).toMatchObject({
      project: {
        id: copy,
        name: "Home",
        constraints: [{ scope: { kind: "project", projectId: copy } }],
      },
      history: { events: [], cursor: 0 },
    });
  });

  test("on another device keeps the ID and the history", async () => {
    const { old, oldPlan } = await twoProjects();
    const tab = openTab(newBrowser(), "other");
    expect(
      await tab.actions.importPlan(await prepare(tab, old), { kind: "create" }),
    ).toEqual({
      ok: true,
      projectId: HOME,
      historyStatus: { kind: "complete" },
    });
    await tab.actions.openProject(HOME);
    expect(openPlan(tab)).toEqual(oldPlan);
    expect(tab.actions.undo().kind).toBe("changed");
    expect(openPlan(tab)?.project.constraints).toEqual([]);
  });

  test("over the same project replaces only that project", async () => {
    const { browser, tab, old, oldPlan } = await twoProjects();
    const office = await planIn(tab, OFFICE);
    expect(
      await tab.actions.importPlan(await prepare(tab, old), {
        kind: "update",
        targetId: HOME,
      }),
    ).toEqual({
      ok: true,
      projectId: HOME,
      historyStatus: { kind: "complete" },
    });
    expect(await planIn(tab, HOME)).toEqual(oldPlan);
    expect(await planIn(tab, OFFICE)).toEqual(office);
    // Two events of Home and one of Office.
    expect(await eventKeys(browser)).toHaveLength(3);
  });

  test("over a different project changes that one only", async () => {
    const { tab, old } = await twoProjects();
    const home = await planIn(tab, HOME);
    await tab.actions.importPlan(await prepare(tab, old), {
      kind: "update",
      targetId: OFFICE,
    });
    expect(await planIn(tab, HOME)).toEqual(home);
    expect(await planIn(tab, OFFICE)).toMatchObject({
      project: { id: OFFICE, name: "Home" },
      history: { events: [] },
    });
  });

  test("over the open project shows the imported plan", async () => {
    const { tab, old, oldPlan } = await twoProjects();
    await tab.actions.openProject(HOME);
    const prepared = await prepare(tab, old);
    await tab.actions.importPlan(prepared, { kind: "update", targetId: HOME });
    expect(openPlan(tab)).toEqual(oldPlan);
    tab.actions.runCommand(rename("After"));
    expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });
    await tab.actions.closeProject();
    expect((await planIn(tab, HOME))?.project.name).toBe("After");
  });

  test("over a different open project says that the history is gone", async () => {
    const { tab, old } = await twoProjects();
    await tab.actions.openProject(OFFICE);
    const prepared = await prepare(tab, old);
    await tab.actions.importPlan(prepared, {
      kind: "update",
      targetId: OFFICE,
    });
    expect(tab.state.getState().open).toMatchObject({
      plan: { project: { id: OFFICE, name: "Home" }, history: { events: [] } },
      historyStatus: { kind: "dropped", reason: "project-id-changed" },
      save: { kind: "saved" },
    });
  });

  test("does not replace a change that the user has not seen", async () => {
    const { browser, tab, old } = await twoProjects();
    const prepared = await prepare(tab, old);
    const other = openTab(browser, "other");
    await other.actions.openProject(HOME);
    other.actions.runCommand(rename("Newer"));
    await other.actions.saveNow();
    const before = await dump(browser);
    expect(
      await tab.actions.importPlan(prepared, {
        kind: "update",
        targetId: HOME,
      }),
    ).toEqual({ ok: false, reason: "conflict" });
    expect(await dump(browser)).toEqual(before);
  });

  test("refuses an unknown target", async () => {
    const { tab, old } = await twoProjects();
    expect(
      await tab.actions.importPlan(await prepare(tab, old), {
        kind: "update",
        targetId: projectId("gone"),
      }),
    ).toEqual({ ok: false, reason: "unknown-target" });
  });

  test("gives the reason for a file that cannot be read", async () => {
    const { browser, tab } = await twoProjects();
    const before = await dump(browser);
    const read = (json: string) =>
      tab.actions.prepareImport({ kind: "save-file", json });
    expect(await read("{")).toEqual({
      ok: false,
      reason: "unreadable-import",
      error: "invalid-json",
    });
    expect(await read('{"schemaVersion":99}')).toEqual({
      ok: false,
      reason: "unreadable-import",
      error: "newer-version",
    });
    expect(await dump(browser)).toEqual(before);
  });
});

describe("an import of a shared plan", () => {
  test("adds the plan without a history", async () => {
    const { tab, old, oldPlan } = await twoProjects();
    if (oldPlan === null) throw new Error("no plan");
    const share = encodeSharePayload(oldPlan.project);
    if (!share.ok) throw new Error(share.error);
    const other = openTab(newBrowser(), "other");
    const ready = await other.actions.prepareImport({
      kind: "share",
      payload: share.payload,
    });
    if (!ready.ok) throw new Error(ready.reason);
    expect(
      await other.actions.importPlan(ready.prepared, { kind: "create" }),
    ).toEqual({
      ok: true,
      projectId: HOME,
      historyStatus: { kind: "complete" },
    });
    expect(await planIn(other, HOME)).toEqual({
      project: oldPlan.project,
      history: { events: [], cursor: 0 },
    });
    expect(old).toContain(eventId("tab-e1"));
    expect(tab.state.getState().open).toBeNull();
  });

  test("gives the reason for a payload that cannot be read", async () => {
    const tab = openTab(newBrowser());
    expect(
      await tab.actions.prepareImport({ kind: "share", payload: "x" }),
    ).toEqual({
      ok: false,
      reason: "unreadable-import",
      error: "invalid-encoding",
    });
  });
});
