import { describe, expect, test } from "bun:test";
import { constraintId, groupId, partId, projectId } from "../src/Ids";
import type { Project } from "../src/Project";
import {
  applyProjectSlice,
  diffProjects,
  ProjectSliceSchema,
} from "../src/ProjectSlice";
import { projectScope } from "../src/Scope";
import { box, drawer, home, rule, shape } from "./fixtures";

const base: Project = {
  ...home(),
  partLinks: { [partId("bin-1x1")]: "https://example.com/a" },
  constraints: [
    rule("r", projectScope(projectId("home")), {
      kind: "keepAtLeast",
      partId: partId("bin-1x1"),
      count: 1,
    }),
  ],
};

const [a, b, c] = base.surfaces;
const changedB = {
  ...b,
  layout: { ...b.layout, placements: [box("other")] },
};

const changes: readonly (readonly [string, Project])[] = [
  ["nothing", base],
  ["rename and units", { ...base, name: "Shop", displayUnit: "in" }],
  ["add at the end", { ...base, surfaces: [a, b, c, drawer("d")] }],
  ["add in the middle", { ...base, surfaces: [a, drawer("d"), b, c] }],
  ["remove the first", { ...base, surfaces: [b, c] }],
  ["remove the middle", { ...base, surfaces: [a, c] }],
  ["change one", { ...base, surfaces: [a, changedB, c] }],
  ["reorder", { ...base, surfaces: [c, a, b] }],
  [
    "add, remove, change, and reorder",
    { ...base, surfaces: [drawer("d"), c, changedB] },
  ],
  [
    "all collections",
    {
      ...base,
      groups: [{ id: groupId("new"), name: "New" }, ...base.groups],
      surfaceShapes: [{ ...shape, name: "Renamed" }],
      constraints: [],
    },
  ],
  [
    "a part link added, changed",
    {
      ...base,
      partLinks: {
        [partId("bin-1x1")]: "https://example.com/b",
        [partId("bin-2x2")]: "http://example.com/c",
      },
    },
  ],
  ["a part link removed", { ...base, partLinks: {} }],
];

describe("project delta", () => {
  test.each(changes)("undo and redo restore exactly: %s", (_label, next) => {
    const delta = diffProjects(base, next);
    expect(applyProjectSlice(base, delta.after)).toEqual(next);
    expect(applyProjectSlice(next, delta.before)).toEqual(base);
    expect(ProjectSliceSchema.parse(delta.before)).toEqual(delta.before);
    expect(ProjectSliceSchema.parse(delta.after)).toEqual(delta.after);
  });

  test("an unchanged project gives an empty delta", () => {
    expect(diffProjects(base, structuredClone(base))).toEqual({
      before: {},
      after: {},
    });
  });

  test("a change to one surface carries only that surface", () => {
    const delta = diffProjects(base, {
      ...base,
      surfaces: [a, changedB, c],
    });
    expect(delta).toEqual({
      before: { surfaces: { byId: { [b.id]: b } } },
      after: { surfaces: { byId: { [b.id]: changedB } } },
    });
  });

  test("undo of one surface leaves a later change to another surface", () => {
    const delta = diffProjects(base, { ...base, surfaces: [a, changedB, c] });
    const later = { ...base, surfaces: [{ ...a, name: "New" }, changedB, c] };
    expect(applyProjectSlice(later, delta.before).surfaces).toEqual([
      { ...a, name: "New" },
      b,
      c,
    ]);
  });

  test("an entity under the ID of another entity is rejected", () => {
    expect(
      ProjectSliceSchema.safeParse({ surfaces: { byId: { other: a } } })
        .success,
    ).toBe(false);
  });

  test("null marks an entity that does not exist on one side", () => {
    const delta = diffProjects(base, { ...base, constraints: [] });
    expect(delta.after.constraints).toEqual({
      byId: { [constraintId("r")]: null },
      order: [],
    });
    expect(delta.before.constraints?.order).toEqual([constraintId("r")]);
  });
});
