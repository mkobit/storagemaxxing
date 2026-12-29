import { describe, expect, test } from "bun:test";
import { ruleId, groupId, partId, projectId } from "../src/Ids";
import type { Project } from "../src/Project";
import {
  applyProjectSlice,
  diffProjects,
  ProjectSliceSchema,
} from "../src/ProjectSlice";
import { projectScope } from "../src/Scope";
import { part, drawer, home, rule, spaceType } from "./fixtures";

const base: Project = {
  ...home(),
  partLinks: { [partId("bin-1x1")]: "https://example.com/a" },
  rules: [
    rule("r", projectScope(projectId("home")), {
      kind: "keepAtLeast",
      partId: partId("bin-1x1"),
      count: 1,
      per: "total",
    }),
  ],
};

const [a, b, c] = base.spaces;
const changedB = {
  ...b,
  layout: { ...b.layout, placedParts: [part("other")] },
};

const changes: readonly (readonly [string, Project])[] = [
  ["nothing", base],
  ["rename and units", { ...base, name: "Shop", displayUnit: "in" }],
  ["add at the end", { ...base, spaces: [a, b, c, drawer("d")] }],
  ["add in the middle", { ...base, spaces: [a, drawer("d"), b, c] }],
  ["remove the first", { ...base, spaces: [b, c] }],
  ["remove the middle", { ...base, spaces: [a, c] }],
  ["change one", { ...base, spaces: [a, changedB, c] }],
  ["reorder", { ...base, spaces: [c, a, b] }],
  [
    "add, remove, change, and reorder",
    { ...base, spaces: [drawer("d"), c, changedB] },
  ],
  [
    "all collections",
    {
      ...base,
      groups: [{ id: groupId("new"), name: "New" }, ...base.groups],
      spaceTypes: [{ ...spaceType, name: "Renamed" }],
      rules: [],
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

  test("a change to one space carries only that space", () => {
    const delta = diffProjects(base, {
      ...base,
      spaces: [a, changedB, c],
    });
    expect(delta).toEqual({
      before: { spaces: { byId: { [b.id]: b } } },
      after: { spaces: { byId: { [b.id]: changedB } } },
    });
  });

  test("undo of one space leaves a later change to another space", () => {
    const delta = diffProjects(base, { ...base, spaces: [a, changedB, c] });
    const later = { ...base, spaces: [{ ...a, name: "New" }, changedB, c] };
    expect(applyProjectSlice(later, delta.before).spaces).toEqual([
      { ...a, name: "New" },
      b,
      c,
    ]);
  });

  test("an entity under the ID of another entity is rejected", () => {
    expect(
      ProjectSliceSchema.safeParse({ spaces: { byId: { other: a } } }).success,
    ).toBe(false);
  });

  test("null marks an entity that does not exist on one side", () => {
    const delta = diffProjects(base, { ...base, rules: [] });
    expect(delta.after.rules).toEqual({
      byId: { [ruleId("r")]: null },
      order: [],
    });
    expect(delta.before.rules?.order).toEqual([ruleId("r")]);
  });
});
