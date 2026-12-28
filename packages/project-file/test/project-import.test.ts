import { describe, expect, test } from "bun:test";
import { projectId } from "@storagemaxxing/domain/Ids";
import { listKeepAtLeastTotals } from "@storagemaxxing/domain/Constraints";
import type { Project } from "@storagemaxxing/domain/Project";
import { applyImport, listImportOptions } from "../src/ProjectImport";
import { chestProject } from "./fixtures";

const home = chestProject("home", "Home", 2);
const office = chestProject("office", "Office", 1);
const garage = chestProject("garage", "Garage", 1);
const saved: readonly Project[] = Object.freeze([home, office, garage]);

const activeRules = (project: Project) =>
  listKeepAtLeastTotals(project.constraints).filter(
    (c) => c.scope.kind === "project" && c.scope.projectId === project.id,
  );

describe("options", () => {
  test("offers a new project and one update for each saved project", () => {
    const incoming = chestProject("office", "Garage", 3);
    expect(listImportOptions(saved, incoming)).toEqual([
      { kind: "create" },
      {
        kind: "update",
        targetId: projectId("office"),
        targetName: "Office",
        match: "same-id",
        identical: false,
      },
      {
        kind: "update",
        targetId: projectId("garage"),
        targetName: "Garage",
        match: "same-name",
        identical: false,
      },
      {
        kind: "update",
        targetId: projectId("home"),
        targetName: "Home",
        match: "none",
        identical: false,
      },
    ]);
  });

  test("marks an update that changes nothing", () => {
    expect(listImportOptions(saved, home)[1]).toMatchObject({
      targetId: "home",
      identical: true,
    });
  });

  test("offers only a new project when nothing is saved", () => {
    expect(listImportOptions([], home)).toEqual([{ kind: "create" }]);
  });
});

describe("apply", () => {
  const incoming = chestProject("phone", "Phone plan", 3);

  test("adds a new project with the given ID and keeps the others", () => {
    const result = applyImport(saved, incoming, {
      kind: "create",
      newId: projectId("copy"),
    });
    expect(result.ok && result.projects.slice(0, 3)).toEqual([...saved]);
    expect(result.ok && result.projects[3]).toEqual(
      chestProject("copy", "Phone plan", 3),
    );
    expect(result.ok && result.projectId).toBe(projectId("copy"));
  });

  test("keeps project rules active under the new ID", () => {
    const result = applyImport(saved, incoming, {
      kind: "create",
      newId: projectId("copy"),
    });
    expect(result.ok && activeRules(result.projects[3])).toHaveLength(1);
  });

  test("never reuses the ID of a saved project", () => {
    expect(
      applyImport(saved, incoming, {
        kind: "create",
        newId: projectId("home"),
      }),
    ).toEqual({ ok: false, error: "id-in-use" });
  });

  test("updates only the named project and keeps its ID", () => {
    const result = applyImport(saved, incoming, {
      kind: "update",
      targetId: projectId("office"),
    });
    expect(result.ok && result.projects).toEqual([
      home,
      chestProject("office", "Phone plan", 3),
      garage,
    ]);
    expect(result.ok && result.projects[0]).toBe(home);
    expect(result.ok && activeRules(result.projects[1])).toHaveLength(1);
  });

  test("does not add a project when the target is missing", () => {
    expect(
      applyImport(saved, incoming, {
        kind: "update",
        targetId: projectId("gone"),
      }),
    ).toEqual({ ok: false, error: "unknown-target" });
  });

  test("does not overwrite two projects that share one ID", () => {
    expect(
      applyImport([home, home], incoming, {
        kind: "update",
        targetId: projectId("home"),
      }),
    ).toEqual({ ok: false, error: "ambiguous-target" });
  });
});
