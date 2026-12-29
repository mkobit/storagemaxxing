import { inchesToUm } from "@storagemaxxing/geometry/Micrometres";
import type { Attribution } from "@storagemaxxing/domain/Attribution";
import type { CatalogLink } from "@storagemaxxing/domain/CatalogLink";
import { ContainerPartSchema, type Part } from "@storagemaxxing/domain/Part";
import { SystemSchema, type System } from "@storagemaxxing/domain/System";

const ATTRIBUTION: Attribution = {
  author: "Schaller Corporation",
  sourceUrl: "https://www.schallercorporation.com/",
  license: "LicenseRef-vendor-product-facts",
};

const LINKS: readonly CatalogLink[] = [
  {
    kind: "store",
    label: "Schaller Corporation",
    url: "https://www.schallercorporation.com/",
  },
];

export const SCHALLER_SYSTEM: System = SystemSchema.parse({
  id: "schaller",
  name: "Schaller",
  attribution: ATTRIBUTION,
  gridIds: [],
  hardware: [],
  packs: [],
  links: LINKS,
});

/**
 * The body is 0.1 in smaller than its nominal size, so this clearance makes a
 * bin occupy its nominal size. The legacy tolerance of 0.02 in has no source,
 * and it would let the app plan more bins than the nominal size permits.
 */
const CLEARANCE_PER_SIDE = inchesToUm(0.05);

/** `[id, name, sku, width in, depth in, height in, cents]` */
type Row = readonly [string, string, string, number, number, number, number];

const ROWS: readonly Row[] = [
  ["1x1x2", "Schaller 1x2 - 1 inch depth", "SCH-112", 0.9, 1.9, 1, 35],
  ["1x1x3", "Schaller 1x3 - 1 inch depth", "SCH-113", 0.9, 2.9, 1, 40],
  ["1x1x4", "Schaller 1x4 - 1 inch depth", "SCH-114", 0.9, 3.9, 1, 45],
  ["1x1x6", "Schaller 1x6 - 1 inch depth", "SCH-116", 0.9, 5.9, 1, 55],
  ["1x2x2", "Schaller 2x2 - 1 inch depth", "SCH-122", 1.9, 1.9, 1, 45],
  ["1x2x3", "Schaller 2x3 - 1 inch depth", "SCH-123", 1.9, 2.9, 1, 55],
  ["1x2x4", "Schaller 2x4 - 1 inch depth", "SCH-124", 1.9, 3.9, 1, 65],
  ["1x2x6", "Schaller 2x6 - 1 inch depth", "SCH-126", 1.9, 5.9, 1, 85],
  ["1x3x3", "Schaller 3x3 - 1 inch depth", "SCH-133", 2.9, 2.9, 1, 70],
  ["1x3x6", "Schaller 3x6 - 1 inch depth", "SCH-136", 2.9, 5.9, 1, 115],
  ["2x1x2", "Schaller 1x2 - 2 inch depth", "SCH-212", 0.9, 1.9, 1.75, 45],
  ["2x1x3", "Schaller 1x3 - 2 inch depth", "SCH-213", 0.9, 2.9, 1.75, 55],
  ["2x1x4", "Schaller 1x4 - 2 inch depth", "SCH-214", 0.9, 3.9, 1.75, 65],
  ["2x1x6", "Schaller 1x6 - 2 inch depth", "SCH-216", 0.9, 5.9, 1.75, 85],
  ["2x2x2", "Schaller 2x2 - 2 inch depth", "SCH-222", 1.9, 1.9, 1.75, 65],
  ["2x2x3", "Schaller 2x3 - 2 inch depth", "SCH-223", 1.9, 2.9, 1.75, 85],
  ["2x2x4", "Schaller 2x4 - 2 inch depth", "SCH-224", 1.9, 3.9, 1.75, 105],
  ["2x2x6", "Schaller 2x6 - 2 inch depth", "SCH-226", 1.9, 5.9, 1.75, 140],
  ["2x3x3", "Schaller 3x3 - 2 inch depth", "SCH-233", 2.9, 2.9, 1.75, 115],
  ["2x3x4", "Schaller 3x4 - 2 inch depth", "SCH-234", 2.9, 3.9, 1.75, 140],
  ["2x3x6", "Schaller 3x6 - 2 inch depth", "SCH-236", 2.9, 5.9, 1.75, 200],
  ["2x3x12", "Schaller 3x12 - 2 inch depth", "SCH-2312", 2.9, 11.9, 1.75, 375],
  ["2x4x4", "Schaller 4x4 - 2 inch depth", "SCH-244", 3.9, 3.9, 1.75, 180],
  ["2x4x6", "Schaller 4x6 - 2 inch depth", "SCH-246", 3.9, 5.9, 1.75, 260],
  ["2x6x6", "Schaller 6x6 - 2 inch depth", "SCH-266", 5.9, 5.9, 1.75, 375],
  ["3x1x2", "Schaller 1x2 - 3 inch depth", "SCH-312", 0.9, 1.9, 2.75, 55],
  ["3x1x3", "Schaller 1x3 - 3 inch depth", "SCH-313", 0.9, 2.9, 2.75, 70],
  ["3x1x4", "Schaller 1x4 - 3 inch depth", "SCH-314", 0.9, 3.9, 2.75, 85],
  ["3x1x6", "Schaller 1x6 - 3 inch depth", "SCH-316", 0.9, 5.9, 2.75, 115],
  ["3x2x2", "Schaller 2x2 - 3 inch depth", "SCH-322", 1.9, 1.9, 2.75, 85],
  ["3x2x3", "Schaller 2x3 - 3 inch depth", "SCH-323", 1.9, 2.9, 2.75, 115],
  ["3x2x4", "Schaller 2x4 - 3 inch depth", "SCH-324", 1.9, 3.9, 2.75, 140],
  ["3x2x6", "Schaller 2x6 - 3 inch depth", "SCH-326", 1.9, 5.9, 2.75, 200],
  ["3x3x3", "Schaller 3x3 - 3 inch depth", "SCH-333", 2.9, 2.9, 2.75, 155],
  ["3x3x4", "Schaller 3x4 - 3 inch depth", "SCH-334", 2.9, 3.9, 2.75, 200],
  ["3x3x6", "Schaller 3x6 - 3 inch depth", "SCH-336", 2.9, 5.9, 2.75, 285],
  ["3x3x12", "Schaller 3x12 - 3 inch depth", "SCH-3312", 2.9, 11.9, 2.75, 550],
  ["3x4x4", "Schaller 4x4 - 3 inch depth", "SCH-344", 3.9, 3.9, 2.75, 260],
  ["3x4x6", "Schaller 4x6 - 3 inch depth", "SCH-346", 3.9, 5.9, 2.75, 375],
  ["3x6x6", "Schaller 6x6 - 3 inch depth", "SCH-366", 5.9, 5.9, 2.75, 550],
];

export const SCHALLER_PARTS: readonly Part[] = ROWS.map(
  ([key, name, sku, width, depth, height, amountCents]) =>
    ContainerPartSchema.parse({
      kind: "container",
      id: `schaller-${key}`,
      systemId: SCHALLER_SYSTEM.id,
      name,
      sku,
      attribution: ATTRIBUTION,
      evidence: {
        footprint: "unverified",
        height: "unverified",
        note: "No vendor source was readable.",
      },
      clearancePerSide: CLEARANCE_PER_SIDE,
      params: {},
      hardware: [],
      links: LINKS,
      price: { amountCents, currency: "USD", status: "estimated" },
      size: {
        width: inchesToUm(width),
        depth: inchesToUm(depth),
        height: inchesToUm(height),
      },
      mounts: [{ kind: "loose" }],
    }),
);
