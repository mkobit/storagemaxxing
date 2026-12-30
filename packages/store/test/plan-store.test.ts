import { describe, expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import { serializeSaveFile } from "@storagemaxxing/project-file/SaveFile";
import { EMPTY_HISTORY } from "@storagemaxxing/domain/History";
import { eventId, projectId, spaceId } from "@storagemaxxing/domain/Ids";
import { createEmptyProject } from "@storagemaxxing/domain/Project";
import { projectScope } from "@storagemaxxing/domain/Scope";
import { ruleId, partId } from "@storagemaxxing/domain/Ids";
import { browserPlanEnvironment } from "../src/planEnvironment";
import {
  addDrawer,
  createNamed,
  newBrowser,
  openPlan,
  openTab,
  rename,
} from "./plan-fixtures";

const homeTab = async () => {
  const tab = openTab(newBrowser());
  await createNamed(tab, "Home");
  return tab;
};

describe("a new project", () => {
  test("is open, empty, and saved", async () => {
    const tab = openTab(newBrowser());
    expect(
      await tab.actions.createProject({ name: "Home", displayUnit: "in" }),
    ).toEqual({ ok: true, projectId: projectId("tab-p1") });
    expect(tab.state.getState().open).toEqual({
      plan: {
        project: createEmptyProject(projectId("tab-p1"), "Home", "in"),
        history: EMPTY_HISTORY,
      },
      issues: [],
      historyStatus: { kind: "complete" },
      save: { kind: "saved", savedAt: "2026-12-28T00:01:00.000Z" },
    });
  });

  test("needs a name", async () => {
    const tab = await homeTab();
    expect(await tab.actions.createProject({ name: "" })).toEqual({
      ok: false,
      reason: "invalid-name",
    });
    expect(openPlan(tab)?.project.name).toBe("Home");
  });

  test("keeps the other projects", async () => {
    const tab = await homeTab();
    tab.actions.runCommand(rename("Kitchen"));
    await createNamed(tab, "Office");
    const list = await tab.actions.listProjects();
    expect(list.ok && list.projects).toMatchObject([
      { project: { name: "Office" } },
      { project: { name: "Kitchen" } },
    ]);
  });
});

describe("a command", () => {
  test("gives its event and effects, with the injected IDs and time", async () => {
    const tab = await homeTab();
    const result = tab.actions.runCommand(addDrawer("Top"));
    if (result.kind !== "changed") throw new Error(result.kind);
    expect(result.event).toMatchObject({
      id: "tab-e1",
      command: "addSpace",
      timestamp: "2026-12-28T00:02:00.000Z",
    });
    expect(result.effects.spaceEffects).toMatchObject([
      { spaceId: "tab1.0", change: "added" },
    ]);
    expect(openPlan(tab)?.history).toEqual({
      events: [result.event],
      cursor: 1,
    });
  });

  test("without a change is a normal result", async () => {
    const tab = await homeTab();
    const before = tab.state.getState();
    expect(tab.actions.runCommand(rename("Home"))).toEqual({
      kind: "unchanged",
      reason: "no-change",
    });
    expect(tab.state.getState()).toBe(before);
  });

  test("that is refused gives the reason and changes nothing", async () => {
    const tab = await homeTab();
    const before = tab.state.getState();
    const remove: PlanCommand = {
      kind: "removeSpace",
      spaceId: spaceId("gone"),
    };
    expect(tab.actions.runCommand(remove)).toEqual({
      kind: "refused",
      failure: {
        ok: false,
        reason: "unknown-target",
        entity: "space",
        id: "gone",
      },
    });
    expect(tab.actions.jumpToEvent(eventId("gone"))).toMatchObject({
      kind: "refused",
      failure: { reason: "unknown-event" },
    });
    expect(tab.state.getState()).toBe(before);
  });
});

test("without an open project, each action has a typed result", async () => {
  const tab = openTab(newBrowser());
  const none = { kind: "no-open-project" } as const;
  expect(tab.actions.runCommand(rename("A"))).toEqual(none);
  expect(tab.actions.undo()).toEqual(none);
  expect(tab.actions.redo()).toEqual(none);
  expect(tab.actions.jumpToEvent(eventId("a"))).toEqual(none);
  expect(tab.actions.exportSaveFile()).toEqual({
    ok: false,
    reason: "no-open-project",
  });
  expect(await tab.actions.saveNow()).toBeNull();
  expect(await tab.actions.closeProject()).toEqual({ ok: true });
});

test("a project with problems opens, shows them, and refuses commands", async () => {
  const id = projectId("broken");
  const file = serializeSaveFile(
    {
      ...createEmptyProject(id, "Broken"),
      rules: [
        {
          id: ruleId("rule"),
          scope: projectScope(projectId("gone")),
          strength: "hard",
          content: {
            kind: "keepAtLeast",
            partId: partId("a"),
            count: 1,
            per: "total",
          },
        },
      ],
    },
    EMPTY_HISTORY,
  );
  const tab = openTab(newBrowser());
  const ready =
    file.ok &&
    (await tab.actions.prepareImport({ kind: "save-file", json: file.json }));
  if (!ready || !ready.ok) throw new Error("not prepared");
  const issues = [
    {
      kind: "missing-scope-target",
      ruleId: ruleId("rule"),
      scope: projectScope(projectId("gone")),
    },
  ] as const;
  expect(ready.prepared.incoming.issues).toEqual([...issues]);
  await tab.actions.importPlan(ready.prepared, { kind: "create" });
  expect(await tab.actions.openProject(id)).toMatchObject({
    ok: true,
    issues,
  });
  expect(tab.state.getState().open?.issues).toEqual([...issues]);
  const before = openPlan(tab);
  expect(tab.actions.runCommand(rename("Fixed"))).toEqual({
    kind: "refused",
    failure: { ok: false, reason: "inconsistent-project", issues },
  });
  expect(openPlan(tab)).toBe(before);
  const list = await tab.actions.listProjects();
  expect(list.ok && list.projects).toMatchObject([{ issues }]);
});

test("open, create, and close run in the order of the calls", async () => {
  const tab = await homeTab();
  const office = await createNamed(tab, "Office");
  const home = projectId("tab-p1");
  await Promise.all([
    tab.actions.openProject(home),
    tab.actions.createProject({ name: "Third" }),
    tab.actions.openProject(office),
  ]);
  expect(openPlan(tab)?.project.name).toBe("Office");
  void tab.actions.openProject(home);
  await tab.actions.closeProject();
  expect(tab.state.getState().open).toBeNull();
});

test("a command during an open of the same project is not lost", async () => {
  const tab = await homeTab();
  const opening = tab.actions.openProject(projectId("tab-p1"));
  tab.actions.runCommand(rename("A"));
  await Promise.resolve();
  tab.actions.runCommand(rename("B"));
  await new Promise((resolve) => setTimeout(resolve, 0));
  tab.actions.runCommand(rename("C"));
  expect(await opening).toMatchObject({ ok: true });
  expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });
  expect(openPlan(tab)?.project.name).toBe("C");
  expect(openPlan(tab)?.history.events).toHaveLength(3);
});

test("the browser environment gives short, different IDs and an ISO time", () => {
  const environment = browserPlanEnvironment();
  const ids = Array.from({ length: 200 }, () => environment.newEventId());
  expect(new Set(ids).size).toBe(200);
  expect(environment.newProjectId()).toMatch(/^[a-z0-9]{12}$/);
  expect(environment.newIdSeed()).toMatch(/^[a-z][a-z0-9]{3}$/);
  const now = environment.now();
  expect(new Date(now).toISOString()).toBe(now);
});

test("a preview gives the changed project and changes nothing", async () => {
  const tab = await homeTab();
  const before = openPlan(tab);
  expect(tab.actions.previewCommand(rename("Preview"))?.name).toBe("Preview");
  expect(tab.actions.previewCommand(rename("Home"))).toBeNull();
  expect(openPlan(tab)).toBe(before);
  expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });
});
