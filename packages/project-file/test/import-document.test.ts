import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImportContentsSchema } from "@storagemaxxing/domain/ImportContents";
import { inchesToUm, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { readImportDocument } from "../src/ImportDocument";

const EXAMPLE = readFileSync(
  join(import.meta.dir, "drawer-organizers.import.json"),
  "utf-8",
);

type Edit = readonly [path: readonly (string | number)[], value: unknown];

/** The example with one value replaced. `undefined` removes the field. */
const edited = (...edits: readonly Edit[]): string => {
  const document = JSON.parse(EXAMPLE);
  edits.forEach(([path, value]) => {
    const parent = path.slice(0, -1).reduce((at, key) => at[key], document);
    // eslint-disable-next-line functional/immutable-data -- the test changes a copy of the example
    parent[path[path.length - 1]] = value;
  });
  return JSON.stringify(document);
};

const contentsOf = (text: string) => {
  const result = readImportDocument(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.contents;
};

const errorsOf = (text: string) => {
  const result = readImportDocument(text);
  return result.ok ? [] : result.errors;
};

const SYSTEM = ["systems", 0] as const;
const PART = [...SYSTEM, "parts", 0] as const;
const PACK = [...SYSTEM, "packs", 0] as const;
const SPACE = ["spaces", 0] as const;
const ITEM = ["inventory", 0] as const;

describe("the example document", () => {
  const contents = contentsOf(EXAMPLE);
  const [system] = contents.systems;

  test("gives four types from a listing, and a pack of 25", () => {
    expect(String(system.id)).toBe("import:drawer-organizers");
    expect(system.parts.map(({ name, size }) => [name, size])).toEqual(
      [
        [9, 6],
        [9, 3],
        [6, 3],
        [3, 3],
      ].map(([width, depth]) => [
        `${width} × ${depth} bin`,
        {
          width: inchesToUm(width),
          depth: inchesToUm(depth),
          height: inchesToUm(1.8),
        },
      ]),
    );
    expect(system.parts.map((part) => part.evidence)).toEqual(
      Array.from({ length: 4 }, () => ({
        footprint: "listing",
        height: "listing",
      })),
    );
    const [pack] = system.packs;
    const countOf = Object.fromEntries(
      pack.contents.map(({ partId, count }) => [partId, count]),
    );
    expect(system.parts.map((part) => countOf[part.id])).toEqual([3, 6, 8, 8]);
    expect(contents.inventory).toEqual([
      { type: { kind: "pack", packId: pack.id }, count: 1, owned: false },
    ]);
    expect(pack.links[0].url).toBe("https://example.com/drawer-organizers");
  });

  test("gives one size with three drawers", () => {
    expect(contents.spaces).toEqual([
      {
        groupName: "Chest",
        name: "Drawer",
        kind: "drawer",
        count: 3,
        outline: {
          kind: "rect",
          x: mmToUm(0),
          y: mmToUm(0),
          width: inchesToUm(24),
          height: inchesToUm(15.75),
        },
        usableHeight: inchesToUm(6),
      },
    ]);
  });

  test("is data that the command accepts", () => {
    expect(ImportContentsSchema.parse(contents)).toEqual(contents);
  });
});

describe("a document", () => {
  test("can have measured sizes in millimetres, a color, and no link", () => {
    const text = edited(
      [["units"], "mm"],
      [[...SYSTEM, "link"], undefined],
      [[...SYSTEM, "sizesFrom"], "measured"],
      [[...PART, "width"], 10_000],
      [[...PART, "color"], { hex: "#fff", name: "White" }],
      [
        ["inventory", 1],
        { system: "drawer-organizers", part: "3x3", count: 6, have: true },
      ],
    );
    const contents = contentsOf(text);
    const [part] = contents.systems[0].parts;
    expect(part).toMatchObject({
      size: { width: mmToUm(10_000) },
      evidence: { footprint: "measured", height: "measured" },
      links: [],
    });
    expect(contents.partLooks).toEqual<unknown>({
      [part.id]: { partColor: { kind: "part", color: "#fff", name: "White" } },
    });
    expect(contents.inventory[1]).toMatchObject({
      type: { kind: "part", partId: "import:drawer-organizers/3x3" },
      owned: true,
    });
    expect(ImportContentsSchema.parse(contents)).toEqual(contents);
  });

  test.each(["systems", "inventory", "spaces"])(
    "can leave out %s, if no other section needs it",
    (section) => {
      const text = edited(
        [[section], undefined],
        ...(section === "systems"
          ? ([[["inventory"], undefined]] as const)
          : []),
      );
      expect(contentsOf(text)[section as "systems"]).toEqual([]);
    },
  );
});

describe("a document is refused, and the first error names the place", () => {
  test.each<readonly [string, string, string, Edit]>([
    ["another format", "format", "storagemaxxing-import", [["format"], "x"]],
    ["an unknown version", "version", "version 1", [["version"], 2]],
    ["no version", "version", "version 1", [["version"], undefined]],
    ["no unit", "units", "Missing", [["units"], undefined]],
    ["an unknown unit", "units", '"mm" or "in"', [["units"], "cm"]],
    ["an unknown field", "notes", "Unknown field", [["notes"], "x"]],
    [
      "an image",
      "systems[0].parts[0].image",
      "Unknown field",
      [[...PART, "image"], "https://example.com/a.png"],
    ],
    [
      "a length with a unit in it",
      "systems[0].parts[0].width",
      "a number without a unit",
      [[...PART, "width"], "9 in"],
    ],
    [
      "no height of a drawer",
      "spaces[0].height",
      "Missing",
      [[...SPACE, "height"], undefined],
    ],
    [
      "a size of 0",
      "spaces[0].height",
      "more than 0",
      [[...SPACE, "height"], 0],
    ],
    [
      "a drawer that is too large",
      "spaces[0].outline.width",
      "10 m",
      [[...SPACE, "outline", "width"], 394],
    ],
    [
      "a size that is not finite in micrometres",
      "spaces[0].height",
      "10 m",
      [[...SPACE, "height"], 1e308],
    ],
    [
      "another shape",
      "spaces[0].outline.shape",
      "rectangle",
      [[...SPACE, "outline", "shape"], "l-shape"],
    ],
    [
      "too many drawers",
      "spaces[0].count",
      "not more than 100",
      [[...SPACE, "count"], 101],
    ],
    [
      "a verified size",
      "systems[0].sizesFrom",
      '"listing" or "measured"',
      [[...SYSTEM, "sizesFrom"], "verified"],
    ],
    [
      "a link that is not HTTPS",
      "systems[0].link",
      "https://",
      [[...SYSTEM, "link"], "http://example.com"],
    ],
    [
      "a script as a link",
      "systems[0].link",
      "https://",
      [[...SYSTEM, "link"], "javascript:alert(1)"],
    ],
    [
      "HTML in a name",
      "systems[0].name",
      "without HTML",
      [[...SYSTEM, "name"], "<img src=x>"],
    ],
    [
      "a system without parts",
      "systems[0].parts",
      "one or more parts",
      [[...SYSTEM, "parts"], []],
    ],
    [
      "a key with a slash",
      "systems[0].key",
      "letters",
      [[...SYSTEM, "key"], "a/b"],
    ],
    [
      "one key for two parts",
      "systems[0].parts[1].key",
      "9x6",
      [[...SYSTEM, "parts", 1, "key"], "9x6"],
    ],
    [
      "a pack that names a missing part",
      'systems[0].packs[0].contents["12x6"]',
      'no part with the key "12x6"',
      [[...PACK, "contents", "12x6"], 1],
    ],
    [
      "a pack with a part count of 0",
      'systems[0].packs[0].contents["9x6"]',
      "more than 0",
      [[...PACK, "contents", "9x6"], 0],
    ],
    [
      "an item of a missing system",
      "inventory[0].system",
      'no system with the key "other"',
      [[...ITEM, "system"], "other"],
    ],
    [
      "an item of a missing pack",
      "inventory[0].pack",
      'no pack with the key "50-pack"',
      [[...ITEM, "pack"], "50-pack"],
    ],
    [
      "an item with a pack and a part",
      "inventory[0]",
      "not both",
      [[...ITEM, "part"], "9x6"],
    ],
  ])("%s", (_name, path, reason, edit) => {
    // One problem can cause more errors, for example in the names of a part.
    expect(errorsOf(edited(edit))[0]).toEqual({
      path,
      reason: expect.stringContaining(reason),
    });
  });

  test("a key that JavaScript would hide", () => {
    const text = EXAMPLE.replace('"9x6": 3', '"9x6": 3, "__proto__": 3');
    expect(errorsOf(text)).toMatchObject([
      { path: "systems[0].packs[0].contents" },
    ]);
  });

  test.each([
    ["text around the JSON", `Here it is: ${EXAMPLE}`, "not JSON"],
    ["a list", "[]", "an object"],
    [
      "no section",
      '{"format":"storagemaxxing-import","version":1,"units":"in"}',
      "no systems",
    ],
    ["too much text", " ".repeat(256 * 1024) + EXAMPLE, "too large"],
  ])("%s", (_name, text, reason) => {
    expect(errorsOf(text)).toEqual([
      { path: "", reason: expect.stringContaining(reason) },
    ]);
  });

  test("two problems in different sections give two errors", () => {
    const text = edited([[...PART, "depth"], -1], [[...SPACE, "count"], 1.5]);
    expect(errorsOf(text).map((error) => error.path)).toEqual([
      "systems[0].parts[0].depth",
      "spaces[0].count",
    ]);
  });
});
