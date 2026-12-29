import { describe, expect, test } from "bun:test";
import {
  areaId,
  groupId,
  keepTogetherGroupId,
  obstructionId,
  projectId,
  spaceId,
  spaceTypeId,
} from "../src/Ids";
import type { Space } from "../src/Planning";
import { createEmptyProject, type Project } from "../src/Project";
import { validateProject } from "../src/ProjectValidation";
import { areaScope, projectScope, spaceScope } from "../src/Scope";
import { groupScope } from "../src/Scope";
import {
  part,
  drawer,
  home,
  rect,
  rule,
  spaceType,
  ungroupedDrawer,
} from "./fixtures";

const area = (id: string, x: number, width: number) => ({
  id: areaId(id),
  name: id,
  outline: rect(x, 0, width, 100),
});

const withFirst = (change: Partial<Space>): Project => {
  const [first, ...rest] = home().spaces;
  return { ...home(), spaces: [{ ...first, ...change }, ...rest] };
};

const systems = { kind: "allowedSystems", systemIds: [] } as const;

const together = (id: string) => ({
  ...part(id),
  settings: {
    ...part(id).settings,
    keepTogether: {
      groupId: keepTogetherGroupId("kt"),
      mode: "adjacent" as const,
    },
  },
});

const a = spaceId("a");

describe("validateProject", () => {
  test.each([
    ["an empty project", createEmptyProject(projectId("p"), "P")],
    ["a chest", home()],
    [
      "a space with no group",
      { ...home(), spaces: [ungroupedDrawer("a"), drawer("b")] },
    ],
    [
      "two areas that share an edge and cover the space",
      withFirst({ areas: [area("l", 0, 40), area("r", 40, 60)] }),
    ],
  ])("has no issue for %s", (_label, project) => {
    expect(validateProject(project)).toEqual([]);
  });

  const cases: readonly (readonly [string, Project, readonly object[]])[] = [
    [
      "overlapping areas",
      withFirst({ areas: [area("l", 0, 60), area("r", 40, 60)] }),
      [{ kind: "areas-overlap", spaceId: a, areaIds: ["l", "r"] }],
    ],
    [
      "an area outside the space",
      withFirst({ areas: [area("l", 0, 101)] }),
      [{ kind: "area-outside-space", spaceId: a, areaId: "l" }],
    ],
    [
      "areas that do not cover the space",
      withFirst({ areas: [area("l", 0, 40)] }),
      [{ kind: "space-not-covered", spaceId: a, uncoveredArea: 6000 }],
    ],
    [
      "a missing space type",
      withFirst({ spaceTypeId: spaceTypeId("gone") }),
      [{ kind: "missing-space-type", spaceId: a, spaceTypeId: "gone" }],
    ],
    [
      "a missing group",
      withFirst({ groupId: groupId("gone") }),
      [{ kind: "missing-group", spaceId: a, groupId: "gone" }],
    ],
    [
      "missing scope targets",
      {
        ...home(),
        rules: [
          rule("p", projectScope(projectId("gone")), systems),
          rule("g", groupScope(groupId("gone")), systems),
          rule("s", spaceScope(spaceId("gone")), systems),
          rule("a", areaScope(a, areaId("gone")), systems),
          rule("ok", areaScope(a, areaId("a-all")), systems),
        ],
      },
      ["p", "g", "s", "a"].map((ruleId) =>
        expect.objectContaining({
          kind: "missing-scope-target",
          ruleId,
        }),
      ),
    ],
    [
      "a keep-together group of one",
      withFirst({
        layout: { ...drawer("a").layout, placedParts: [together("1")] },
      }),
      [
        {
          kind: "keep-together-too-small",
          groupId: "kt",
          placedPartIds: ["1"],
        },
      ],
    ],
    [
      "duplicate spaces",
      { ...home(), spaces: [drawer("a"), drawer("a")] },
      [
        { kind: "duplicate-id", entity: "space", id: "a" },
        { kind: "duplicate-id", entity: "placedPart", id: "a-part" },
      ],
    ],
    [
      "duplicate groups, space types, and rules",
      {
        ...home(),
        groups: [...home().groups, ...home().groups],
        spaceTypes: [spaceType, spaceType],
        rules: [
          rule("r", projectScope(projectId("home")), systems),
          rule("r", projectScope(projectId("home")), systems),
        ],
      },
      [
        { kind: "duplicate-id", entity: "group", id: "chest" },
        { kind: "duplicate-id", entity: "spaceType", id: "spaceType" },
        { kind: "duplicate-id", entity: "rule", id: "r" },
      ],
    ],
    [
      "duplicate IDs in one space",
      withFirst({
        obstructions: [1, 2].map(() => ({
          id: obstructionId("o"),
          name: "Slide",
          outline: rect(0, 0, 1, 1),
        })),
      }),
      [{ kind: "duplicate-id", entity: "obstruction", id: "o", spaceId: a }],
    ],
  ];

  test.each(cases)("reports %s", (_label, project, issues) => {
    expect<unknown>(validateProject(project)).toEqual([...issues]);
  });

  test("does not change the project", () => {
    const project = withFirst({ areas: [area("l", 0, 40)] });
    const copy = structuredClone(project);
    validateProject(project);
    expect(project).toEqual(copy);
  });
});
