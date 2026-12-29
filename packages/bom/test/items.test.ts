import { describe, expect, test } from "bun:test";
import { calculateBom } from "@storagemaxxing/bom/Bom";
import type { BomPartItem } from "@storagemaxxing/bom/BomItem";
import type { BomScope } from "@storagemaxxing/bom/BomScope";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import {
  groupId,
  partId,
  projectId,
  spaceId,
} from "@storagemaxxing/domain/Ids";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { catalogPart, customPart, drawer, home, testCatalog } from "./fixtures";

const scope: BomScope = { kind: "project", projectId: projectId("home") };

const itemsOf = (...placedParts: readonly Parameters<typeof drawer>[1][]) =>
  calculateBom(
    home(placedParts.map((layout, i) => drawer(`${i}`, layout))),
    testCatalog(),
    scope,
  ).items;

describe("catalog part items", () => {
  test("one item has the facts of the part and the count", () => {
    const [item, ...rest] = itemsOf({
      placedParts: [catalogPart("a", "bin"), catalogPart("b", "bin")],
    });
    expect(rest).toEqual([]);
    expect(item).toMatchObject({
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
    expect(Object.keys(item ?? {})).not.toContain("sizeColor");
    expect(Object.keys(item ?? {})).not.toContain("label");
  });

  test("position, rotation, and label do not split an item", () => {
    const items = itemsOf({
      placedParts: [
        catalogPart("a", "bin", { label: "screws" }),
        catalogPart("b", "bin", { rotation: 90 }),
      ],
    });
    expect(items.map((r) => r.count)).toEqual([2]);
  });

  test("an omitted default and an explicit default are one item", () => {
    const items = itemsOf({
      placedParts: [
        catalogPart("a", "tray"),
        catalogPart("b", "tray", {
          params: { slots: 2, lip: micrometres(2_540) },
        }),
        catalogPart("c", "tray", { params: { slots: 3 } }),
      ],
    });
    expect(items.map((r) => r.count).toSorted()).toEqual([1, 2]);
  });

  test("part color splits items; the same color in other spelling does not", () => {
    const red = createPartColor("#F00");
    const items = itemsOf({
      placedParts: [
        catalogPart("a", "bin"),
        catalogPart("b", "bin", { partColor: red }),
        catalogPart("c", "bin", { partColor: createPartColor("#ff0000") }),
      ],
    });
    const isPart = (r: (typeof items)[number]): r is BomPartItem =>
      r.kind === "part";
    expect(
      items.filter(isPart).map((r) => [r.partColor?.color, r.count]),
    ).toEqual([
      [undefined, 1],
      [createPartColor("#ff0000").color, 2],
    ]);
  });

  test("the color of a type counts for each part that has no other color", () => {
    const black = createPartColor("#000000", "Black");
    const clear = createPartColor("#ffffff", "Clear");
    const placedParts = [
      catalogPart("a", "bin"),
      catalogPart("b", "bin"),
      catalogPart("c", "bin", { partColor: clear }),
      catalogPart("d", "box"),
    ];
    const project = home([drawer("a", { placedParts })], {
      partLooks: { [partId("bin")]: { label: "Screws", partColor: black } },
    });
    const { items } = calculateBom(project, testCatalog(), scope);
    expect(
      items.map((item) => [
        item.name,
        item.kind === "part" ? item.partColor?.name : null,
        item.count,
      ]),
    ).toEqual([
      ["Bin", "Black", 2],
      ["Bin", "Clear", 1],
      ["Box", undefined, 1],
    ]);
  });

  test("the order does not depend on the order of placed parts", () => {
    const placedParts = [
      catalogPart("a", "tray"),
      customPart("b", [1, 2, 3]),
      catalogPart("c", "bin"),
      catalogPart("d", "missing"),
    ];
    const forward = itemsOf({ placedParts });
    expect(itemsOf({ placedParts: placedParts.toReversed() })).toEqual(forward);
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
    [drawer("0", { placedParts: [catalogPart("a", "bin")] })],
    { partLinks: { [partId("bin")]: "https://me.example/bin" } },
  );

  test("a user link replaces the catalog link and says so", () => {
    const [item] = calculateBom(project, testCatalog(), scope).items;
    expect(item?.link).toEqual({
      source: "user",
      url: "https://me.example/bin",
    });
  });

  test("an item with no link has a null link", () => {
    const [item] = itemsOf({ placedParts: [catalogPart("a", "box")] });
    expect(item?.link).toBeNull();
  });
});

describe("custom containers", () => {
  test("exchanged width and depth are one item with an unknown price", () => {
    const items = itemsOf({
      placedParts: [
        customPart("a", [100, 200, 50]),
        customPart("b", [200, 100, 50]),
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: "custom",
      count: 2,
      source: "unspecified",
      dimensions: { width: 200, depth: 100, height: 50 },
      price: { status: "unknown" },
      link: null,
    });
  });

  test("height and color split items", () => {
    const items = itemsOf({
      placedParts: [
        customPart("a", [100, 200, 50]),
        customPart("b", [100, 200, 60]),
        customPart("c", [100, 200, 50], { partColor: createPartColor("#000") }),
      ],
    });
    expect(items).toHaveLength(3);
  });
});

describe("unresolved placed parts", () => {
  test("a part that is not in the catalog has an explicit item", () => {
    const items = itemsOf({
      placedParts: [catalogPart("a", "gone"), catalogPart("b", "gone")],
    });
    expect(items).toMatchObject([
      {
        kind: "unresolved",
        reason: "unknownPart",
        partId: "gone",
        count: 2,
        price: { status: "unknown" },
      },
    ]);
  });

  test("parameters that the part rejects have an explicit item", () => {
    const items = itemsOf({
      placedParts: [catalogPart("a", "tray", { params: { slots: 9 } })],
    });
    expect(items).toMatchObject([
      { kind: "unresolved", reason: "invalidParams", count: 1 },
    ]);
  });
});

describe("scopes", () => {
  const project = home([
    drawer("a", { placedParts: [catalogPart("1", "bin")] }),
    drawer("b", { placedParts: [catalogPart("2", "bin")] }),
    drawer("c", { placedParts: [catalogPart("3", "bin")] }, "kitchen"),
  ]);
  const count = (s: Parameters<typeof calculateBom>[2]) =>
    calculateBom(project, testCatalog(), s).items.map((r) => r.count);

  test("space, group, and project scope", () => {
    expect(count({ kind: "space", spaceId: spaceId("a") })).toEqual([1]);
    expect(count({ kind: "group", groupId: groupId("chest") })).toEqual([2]);
    expect(count(scope)).toEqual([3]);
  });

  test("the input does not change", () => {
    const before = structuredClone(project);
    calculateBom(project, testCatalog(), scope);
    expect(project).toEqual(before);
  });
});
