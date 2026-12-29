import { describe, expect, test } from "bun:test";
import {
  importedPackId,
  importedPartId,
  importedSystemId,
  ImportedSystemSchema,
  isIdInSystem,
  isImportedId,
} from "../src/ImportedSystem";
import { partId, systemId } from "../src/Ids";
import { drawerBins } from "../src/testing";

const [first, ...others] = drawerBins.parts;
const [pack] = drawerBins.packs;

const accepts = (value: unknown): boolean =>
  ImportedSystemSchema.safeParse(value).success;

const withPart = (change: object) => ({
  ...drawerBins,
  parts: [{ ...first, ...change }, ...others],
});

describe("an imported system", () => {
  test("keeps its parts and packs", () => {
    expect(ImportedSystemSchema.parse(drawerBins)).toEqual(drawerBins);
  });

  test.each([
    ["an ID without the import prefix", { ...drawerBins, id: "gridfinity" }],
    ["an ID with only the prefix", { ...drawerBins, id: "import:" }],
    ["an ID that looks like a part", { ...drawerBins, id: "import:a/b" }],
    ["a part with a built-in ID", withPart({ id: "gridfinity-1x1x1" })],
    ["a part with the ID of the system", withPart({ id: drawerBins.id })],
    ["a part with an empty key", withPart({ id: `${drawerBins.id}/` })],
    ["a part of another system", withPart({ systemId: "gridfinity" })],
    ["two parts with one ID", withPart({ id: others[0].id })],
    ["no part", { ...drawerBins, parts: [], packs: [] }],
    [
      "a pack with a built-in ID",
      { ...drawerBins, packs: [{ ...pack, id: "pack" }] },
    ],
    ["two packs with one ID", { ...drawerBins, packs: [pack, pack] }],
    [
      "a pack that names a missing part",
      {
        ...drawerBins,
        packs: [
          {
            ...pack,
            contents: [
              { partId: importedPartId(drawerBins.id, "gone"), count: 1 },
            ],
          },
        ],
      },
    ],
    [
      "a pack that names a part two times",
      {
        ...drawerBins,
        packs: [{ ...pack, contents: [pack.contents[0], pack.contents[0]] }],
      },
    ],
    [
      "a pack without contents",
      { ...drawerBins, packs: [{ ...pack, contents: [] }] },
    ],
  ])("refuses %s", (_name, value) => {
    expect(accepts(value)).toBe(false);
  });

  test.each([
    ["listing", true],
    ["measured", true],
    ["verified", false],
    ["unverified", false],
    ["illustrative", false],
  ])("has a size that is %s: %p", (status, expected) => {
    expect(
      accepts(withPart({ evidence: { footprint: status, height: "listing" } })),
    ).toBe(expected);
    expect(
      accepts(withPart({ evidence: { footprint: "listing", height: status } })),
    ).toBe(expected);
  });

  test.each(["javascript:alert(1)", "data:text/html,x", "/local"])(
    "refuses the link %s, because a shared link can contain it",
    (url) => {
      const links = [{ kind: "store", label: "Shop", url }];
      expect(accepts({ ...drawerBins, links })).toBe(false);
      expect(accepts(withPart({ links }))).toBe(false);
      expect(accepts({ ...drawerBins, packs: [{ ...pack, links }] })).toBe(
        false,
      );
      expect(
        accepts({
          ...drawerBins,
          attribution: { ...drawerBins.attribution, sourceUrl: url },
        }),
      ).toBe(false);
    },
  );
});

describe("imported IDs", () => {
  const boxes = importedSystemId("boxes");

  test("name the system and the key", () => {
    expect(String(importedPartId(boxes, "a/b"))).toBe("import:boxes/a/b");
    expect(String(importedPackId(boxes, "two"))).toBe("import:boxes/two");
    expect(isImportedId(boxes)).toBe(true);
    expect(isImportedId(partId("gridfinity-1x1x1"))).toBe(false);
  });

  test("belong to one system, also when a name starts with another", () => {
    const other = importedPartId(importedSystemId("boxes-large"), "a");
    expect(isIdInSystem(boxes, importedPartId(boxes, "a"))).toBe(true);
    expect(isIdInSystem(boxes, other)).toBe(false);
    expect(isIdInSystem(boxes, boxes)).toBe(false);
    expect(isIdInSystem(systemId("a"), "a/b")).toBe(true);
  });
});
