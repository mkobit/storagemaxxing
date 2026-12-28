import { describe, expect, test } from "bun:test";
import { calculateBom } from "@storagemaxxing/bom/Bom";
import type { BomPartRow } from "@storagemaxxing/bom/BomRow";
import type { BomScope } from "@storagemaxxing/bom/BomScope";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import { partId, projectId, surfaceId } from "@storagemaxxing/domain/Ids";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { catalogBox, customBox, drawer, home, testCatalog } from "./fixtures";

const scope: BomScope = { kind: "project", projectId: projectId("home") };

const rowsOf = (...placements: readonly Parameters<typeof drawer>[1][]) =>
  calculateBom(
    home(placements.map((layout, i) => drawer(`${i}`, layout))),
    testCatalog(),
    scope,
  ).rows;

describe("catalog part rows", () => {
  test("one row has the facts of the part and the count", () => {
    const [row, ...rest] = rowsOf({
      placements: [catalogBox("a", "bin"), catalogBox("b", "bin")],
    });
    expect(rest).toEqual([]);
    expect(row).toMatchObject({
      kind: "part",
      partId: "bin",
      name: "Bin",
      sku: "B-1",
      count: 2,
      dimensions: { width: 101_600, depth: 50_800, height: 25_400 },
      evidence: { footprint: "verified", height: "unverified" },
      link: { source: "catalog", url: "https://example.com/bin" },
      price: { status: "known", unitCents: 125, currency: "USD" },
    });
    expect(Object.keys(row ?? {})).not.toContain("sizeColor");
    expect(Object.keys(row ?? {})).not.toContain("label");
  });

  test("position, rotation, and label do not split a row", () => {
    const rows = rowsOf({
      placements: [
        catalogBox("a", "bin", { label: "screws" }),
        catalogBox("b", "bin", { rotation: 90 }),
      ],
    });
    expect(rows.map((r) => r.count)).toEqual([2]);
  });

  test("an omitted default and an explicit default are one row", () => {
    const rows = rowsOf({
      placements: [
        catalogBox("a", "tray"),
        catalogBox("b", "tray", {
          params: { slots: 2, lip: micrometres(2_540) },
        }),
        catalogBox("c", "tray", { params: { slots: 3 } }),
      ],
    });
    expect(rows.map((r) => r.count).toSorted()).toEqual([1, 2]);
  });

  test("part color splits rows; the same color in other spelling does not", () => {
    const red = createPartColor("#F00");
    const rows = rowsOf({
      placements: [
        catalogBox("a", "bin"),
        catalogBox("b", "bin", { partColor: red }),
        catalogBox("c", "bin", { partColor: createPartColor("#ff0000") }),
      ],
    });
    const isPart = (r: (typeof rows)[number]): r is BomPartRow =>
      r.kind === "part";
    expect(
      rows.filter(isPart).map((r) => [r.partColor?.color, r.count]),
    ).toEqual([
      [undefined, 1],
      [createPartColor("#ff0000").color, 2],
    ]);
  });

  test("the order does not depend on the order of placements", () => {
    const placements = [
      catalogBox("a", "tray"),
      customBox("b", [1, 2, 3]),
      catalogBox("c", "bin"),
      catalogBox("d", "missing"),
    ];
    const forward = rowsOf({ placements });
    expect(rowsOf({ placements: placements.toReversed() })).toEqual(forward);
    expect(forward.map((r) => r.name)).toEqual([
      "Bin",
      "Tray",
      "Custom container",
      "missing",
    ]);
  });
});

describe("links", () => {
  const project = home(
    [drawer("0", { placements: [catalogBox("a", "bin")] })],
    { partLinks: { [partId("bin")]: "https://me.example/bin" } },
  );

  test("a user link replaces the catalog link and says so", () => {
    const [row] = calculateBom(project, testCatalog(), scope).rows;
    expect(row?.link).toEqual({
      source: "user",
      url: "https://me.example/bin",
    });
  });

  test("an item with no link has a null link", () => {
    const [row] = rowsOf({ placements: [catalogBox("a", "box")] });
    expect(row?.link).toBeNull();
  });
});

describe("custom containers", () => {
  test("exchanged width and depth are one row with an unknown price", () => {
    const rows = rowsOf({
      placements: [
        customBox("a", [100, 200, 50]),
        customBox("b", [200, 100, 50]),
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "custom",
      count: 2,
      source: "unspecified",
      dimensions: { width: 200, depth: 100, height: 50 },
      price: { status: "unknown" },
      link: null,
    });
  });

  test("height and color split rows", () => {
    const rows = rowsOf({
      placements: [
        customBox("a", [100, 200, 50]),
        customBox("b", [100, 200, 60]),
        customBox("c", [100, 200, 50], { partColor: createPartColor("#000") }),
      ],
    });
    expect(rows).toHaveLength(3);
  });
});

describe("unresolved placements", () => {
  test("a part that is not in the catalog has an explicit row", () => {
    const rows = rowsOf({
      placements: [catalogBox("a", "gone"), catalogBox("b", "gone")],
    });
    expect(rows).toMatchObject([
      {
        kind: "unresolved",
        reason: "unknownPart",
        partId: "gone",
        count: 2,
        price: { status: "unknown" },
      },
    ]);
  });

  test("parameters that the part rejects have an explicit row", () => {
    const rows = rowsOf({
      placements: [catalogBox("a", "tray", { params: { slots: 9 } })],
    });
    expect(rows).toMatchObject([
      { kind: "unresolved", reason: "invalidParams", count: 1 },
    ]);
  });
});

describe("scopes", () => {
  const project = home([
    drawer("a", { placements: [catalogBox("1", "bin")] }),
    drawer("b", { placements: [catalogBox("2", "bin")] }),
    drawer("c", { placements: [catalogBox("3", "bin")] }, "kitchen"),
  ]);
  const count = (s: Parameters<typeof calculateBom>[2]) =>
    calculateBom(project, testCatalog(), s).rows.map((r) => r.count);

  test("surface, group, and project scope", () => {
    expect(count({ kind: "surface", surfaceId: surfaceId("a") })).toEqual([1]);
    expect(
      count({ kind: "group", groupId: project.surfaces[0]!.groupId }),
    ).toEqual([2]);
    expect(count(scope)).toEqual([3]);
  });

  test("the input does not change", () => {
    const before = structuredClone(project);
    calculateBom(project, testCatalog(), scope);
    expect(project).toEqual(before);
  });
});
