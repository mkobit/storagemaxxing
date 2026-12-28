import { describe, expect, test } from "bun:test";
import {
  areaId,
  groupId,
  keepTogetherGroupId,
  obstructionId,
  projectId,
  surfaceId,
  surfaceShapeId,
} from "../src/Ids";
import type { Surface } from "../src/Planning";
import { createEmptyProject, type Project } from "../src/Project";
import { validateProject } from "../src/ProjectValidation";
import { areaScope, projectScope, surfaceScope } from "../src/Scope";
import { groupScope } from "../src/Scope";
import {
  box,
  drawer,
  home,
  rect,
  rule,
  shape,
  ungroupedDrawer,
} from "./fixtures";

const area = (id: string, x: number, width: number) => ({
  id: areaId(id),
  name: id,
  outline: rect(x, 0, width, 100),
});

const withFirst = (change: Partial<Surface>): Project => {
  const [first, ...rest] = home().surfaces;
  return { ...home(), surfaces: [{ ...first, ...change }, ...rest] };
};

const systems = { kind: "allowedSystems", systemIds: [] } as const;

const together = (id: string) => ({
  ...box(id),
  constraints: {
    ...box(id).constraints,
    keepTogether: {
      groupId: keepTogetherGroupId("kt"),
      mode: "adjacent" as const,
    },
  },
});

const a = surfaceId("a");

describe("validateProject", () => {
  test.each([
    ["an empty project", createEmptyProject(projectId("p"), "P")],
    ["a chest", home()],
    [
      "a surface with no group",
      { ...home(), surfaces: [ungroupedDrawer("a"), drawer("b")] },
    ],
    [
      "two areas that share an edge and cover the surface",
      withFirst({ areas: [area("l", 0, 40), area("r", 40, 60)] }),
    ],
  ])("has no issue for %s", (_label, project) => {
    expect(validateProject(project)).toEqual([]);
  });

  const cases: readonly (readonly [string, Project, readonly object[]])[] = [
    [
      "overlapping areas",
      withFirst({ areas: [area("l", 0, 60), area("r", 40, 60)] }),
      [{ kind: "areas-overlap", surfaceId: a, areaIds: ["l", "r"] }],
    ],
    [
      "an area outside the surface",
      withFirst({ areas: [area("l", 0, 101)] }),
      [{ kind: "area-outside-surface", surfaceId: a, areaId: "l" }],
    ],
    [
      "areas that do not cover the surface",
      withFirst({ areas: [area("l", 0, 40)] }),
      [{ kind: "surface-not-covered", surfaceId: a, uncoveredArea: 6000 }],
    ],
    [
      "a missing shape",
      withFirst({ shapeId: surfaceShapeId("gone") }),
      [{ kind: "missing-shape", surfaceId: a, shapeId: "gone" }],
    ],
    [
      "a missing group",
      withFirst({ groupId: groupId("gone") }),
      [{ kind: "missing-group", surfaceId: a, groupId: "gone" }],
    ],
    [
      "missing scope targets",
      {
        ...home(),
        constraints: [
          rule("p", projectScope(projectId("gone")), systems),
          rule("g", groupScope(groupId("gone")), systems),
          rule("s", surfaceScope(surfaceId("gone")), systems),
          rule("a", areaScope(a, areaId("gone")), systems),
          rule("ok", areaScope(a, areaId("a-all")), systems),
        ],
      },
      ["p", "g", "s", "a"].map((constraintId) =>
        expect.objectContaining({
          kind: "missing-scope-target",
          constraintId,
        }),
      ),
    ],
    [
      "a keep-together group of one",
      withFirst({
        layout: { ...drawer("a").layout, placements: [together("1")] },
      }),
      [
        {
          kind: "keep-together-too-small",
          groupId: "kt",
          placementIds: ["1"],
        },
      ],
    ],
    [
      "duplicate surfaces",
      { ...home(), surfaces: [drawer("a"), drawer("a")] },
      [
        { kind: "duplicate-id", entity: "surface", id: "a" },
        { kind: "duplicate-id", entity: "placement", id: "a-box" },
      ],
    ],
    [
      "duplicate groups, shapes, and rules",
      {
        ...home(),
        groups: [...home().groups, ...home().groups],
        surfaceShapes: [shape, shape],
        constraints: [
          rule("r", projectScope(projectId("home")), systems),
          rule("r", projectScope(projectId("home")), systems),
        ],
      },
      [
        { kind: "duplicate-id", entity: "group", id: "chest" },
        { kind: "duplicate-id", entity: "surfaceShape", id: "shape" },
        { kind: "duplicate-id", entity: "constraint", id: "r" },
      ],
    ],
    [
      "duplicate IDs in one surface",
      withFirst({
        obstructions: [1, 2].map(() => ({
          id: obstructionId("o"),
          name: "Slide",
          outline: rect(0, 0, 1, 1),
        })),
      }),
      [{ kind: "duplicate-id", entity: "obstruction", id: "o", surfaceId: a }],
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
