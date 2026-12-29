import { inchesToUm } from "@storagemaxxing/geometry/Micrometres";
import {
  importedPackId,
  importedPartId,
  ImportedSystemSchema,
  importedSystemId,
  type ImportedSystem,
} from "./ImportedSystem";

type SystemSketch = {
  readonly key: string;
  /** Width, depth, and height in inches, by the key of the part. */
  readonly parts: Readonly<Record<string, readonly [number, number, number]>>;
  /** The number of each part, by the key of the pack. */
  readonly packs?: Readonly<Record<string, Readonly<Record<string, number>>>>;
};

/** An imported system for a test, with containers that have no clearance. */
export const importedSystemOf = ({
  key,
  parts,
  packs = {},
}: SystemSketch): ImportedSystem => {
  const id = importedSystemId(key);
  const attribution = {
    author: "Test seller",
    sourceUrl: "https://example.com/listing",
    license: "LicenseRef-vendor-product-facts",
  };
  return ImportedSystemSchema.parse({
    id,
    name: key,
    attribution,
    gridIds: [],
    hardware: [],
    links: [],
    parts: Object.entries(parts).map(([part, [width, depth, height]]) => ({
      kind: "container",
      id: importedPartId(id, part),
      systemId: id,
      name: `${part} bin`,
      attribution,
      evidence: { footprint: "listing", height: "listing" },
      clearancePerSide: 0,
      params: {},
      hardware: [],
      links: [],
      mounts: [{ kind: "loose" }],
      size: {
        width: inchesToUm(width),
        depth: inchesToUm(depth),
        height: inchesToUm(height),
      },
    })),
    packs: Object.entries(packs).map(([pack, contents]) => ({
      id: importedPackId(id, pack),
      name: `${pack} pack`,
      contents: Object.entries(contents).map(([part, count]) => ({
        partId: importedPartId(id, part),
        count,
      })),
      links: [],
    })),
  });
};

/** The pack of 25 drawer bins in the domain model. */
export const drawerBins = importedSystemOf({
  key: "drawer-bins",
  parts: {
    "9x6": [9, 6, 1.8],
    "9x3": [9, 3, 1.8],
    "6x3": [6, 3, 1.8],
    "3x3": [3, 3, 1.8],
  },
  packs: { "25": { "9x6": 3, "9x3": 6, "6x3": 8, "3x3": 8 } },
});
