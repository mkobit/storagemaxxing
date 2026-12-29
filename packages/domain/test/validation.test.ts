import { describe, expect, test } from "bun:test";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import {
  gridId,
  groupId,
  keepTogetherGroupId,
  layoutGridId,
  partId,
  placedPartId,
  projectId,
  spaceId,
  spaceTypeId,
  zoneId,
} from "../src/Ids";
import type { LayoutGrid } from "../src/LayoutGrid";
import type { PlacedPart } from "../src/PlacedPart";
import type { Space } from "../src/Planning";
import { createEmptyProject, type Project } from "../src/Project";
import { validateProject } from "../src/ProjectValidation";
import { projectScope, spaceScope, zoneScope } from "../src/Scope";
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

const zone = (id: string, x: number, width: number) => ({
  id: zoneId(id),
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
const { layout } = drawer("a");

const onGrid = (id: string, grid: string): PlacedPart => ({
  ...part(id),
  mount: {
    kind: "base",
    layoutGridId: layoutGridId(grid),
    cell: { x: 0, y: 0 },
  },
});

const grid = (base: string): LayoutGrid => ({
  id: layoutGridId("grid"),
  origin: "auto",
  gridId: gridId("cells"),
  position: { x: micrometres(0), y: micrometres(0) },
  rotation: 0,
  cells: [{ x: 0, y: 0, columns: 2, rows: 2 }],
  base: { id: placedPartId(base), partId: partId("plate") },
});

describe("validateProject", () => {
  test.each([
    ["an empty project", createEmptyProject(projectId("p"), "P")],
    ["a chest", home()],
    [
      "a space with no group",
      { ...home(), spaces: [ungroupedDrawer("a"), drawer("b")] },
    ],
    [
      "two zones that share an edge and cover the space",
      withFirst({ zones: [zone("l", 0, 40), zone("r", 40, 60)] }),
    ],
    ["a space with no zone", withFirst({ zones: [] })],
    [
      "zones that do not cover the space, or that go outside it",
      withFirst({ zones: [zone("l", 10, 20), zone("r", 90, 60)] }),
    ],
  ])("has no issue for %s", (_label, project) => {
    expect(validateProject(project)).toEqual([]);
  });

  const cases: readonly (readonly [string, Project, readonly object[]])[] = [
    [
      "two zones with a choice that partly overlap",
      {
        ...withFirst({ zones: [zone("l", 0, 60), zone("r", 40, 60)] }),
        rules: [
          rule("1", zoneScope(a, zoneId("l")), systems),
          rule("2", zoneScope(a, zoneId("r")), { kind: "leaveOpen" }),
        ],
      },
      [{ kind: "zones-conflict", spaceId: a, zoneIds: ["l", "r"] }],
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
          rule("z", zoneScope(a, zoneId("gone")), systems),
          rule("ok", zoneScope(a, zoneId("a-all")), systems),
        ],
      },
      ["p", "g", "s", "z"].map((ruleId) =>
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
        zones: [1, 2].map(() => ({
          id: zoneId("o"),
          name: "Slide",
          outline: rect(0, 0, 1, 1),
        })),
      }),
      [{ kind: "duplicate-id", entity: "zone", id: "o", spaceId: a }],
    ],
    [
      "a part on a grid that the space does not have",
      withFirst({
        layout: { ...layout, placedParts: [onGrid("1", "gone")] },
      }),
      [
        {
          kind: "missing-layout-grid",
          spaceId: a,
          placedPartId: "1",
          layoutGridId: "gone",
        },
      ],
    ],
    [
      "a base with the ID of a placed part",
      withFirst({
        layout: { ...layout, grids: [grid("1")], placedParts: [part("1")] },
      }),
      [{ kind: "duplicate-id", entity: "placedPart", id: "1" }],
    ],
  ];

  test.each(cases)("reports %s", (_label, project, issues) => {
    expect<unknown>(validateProject(project)).toEqual([...issues]);
  });

  test("does not change the project", () => {
    const project = withFirst({ zones: [zone("l", 0, 40)] });
    const copy = structuredClone(project);
    validateProject(project);
    expect(project).toEqual(copy);
  });
});
