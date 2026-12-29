import { inchesToUm } from "@storagemaxxing/geometry/Micrometres";
import type { Attribution } from "@storagemaxxing/domain/Attribution";
import type { CatalogLink } from "@storagemaxxing/domain/CatalogLink";
import { ContainerPartSchema, type Part } from "@storagemaxxing/domain/Part";
import { SystemSchema, type System } from "@storagemaxxing/domain/System";

const ATTRIBUTION: Attribution = {
  author: "Akro-Mils",
  sourceUrl: "https://akro-mils.com/",
  license: "LicenseRef-vendor-product-facts",
};

const LINKS: readonly CatalogLink[] = [
  {
    kind: "store",
    label: "Akro-Mils AkroBins",
    url: "https://akro-mils.com/Products/Types/Plastic-Storage-Containers/AkroBins",
  },
];

export const AKROMILS_SYSTEM: System = SystemSchema.parse({
  id: "akromils",
  name: "Akro-Mils",
  attribution: ATTRIBUTION,
  gridIds: [],
  hardware: [],
  packs: [],
  links: LINKS,
});

const CLEARANCE_PER_SIDE = inchesToUm(0.05);

/** `[key, name, sku, width in, depth in, height in, cents]` */
type Row = readonly [string, string, string, number, number, number, number];

const ROWS: readonly Row[] = [
  ["30010", 'Akro-Mils 30010 4"x4-1/8"x3"', "30010", 3.9, 4.025, 3, 125],
  ["30020", 'Akro-Mils 30020 5-1/2"x4-1/8"x3"', "30020", 5.4, 4.025, 3, 150],
  ["30030", 'Akro-Mils 30030 7-3/8"x4-1/8"x3"', "30030", 7.275, 4.025, 3, 200],
  ["30040", 'Akro-Mils 30040 10-7/8"x5-1/2"x5"', "30040", 10.775, 5.4, 5, 350],
  ["30050", 'Akro-Mils 30050 10-7/8"x5-1/2"x7"', "30050", 10.775, 5.4, 7, 500],
  [
    "30060",
    'Akro-Mils 30060 10-7/8"x5-1/2"x11"',
    "30060",
    10.775,
    5.4,
    11,
    800,
  ],
  ["30120", 'Akro-Mils 30120 18"x6"x9"', "30120", 17.9, 5.9, 9, 1200],
  ["30130", 'Akro-Mils 30130 18"x8"x9"', "30130", 17.9, 7.9, 9, 1500],
  ["30140", 'Akro-Mils 30140 18"x12"x9"', "30140", 17.9, 11.9, 9, 1800],
  ["30150", 'Akro-Mils 30150 18"x12"x12"', "30150", 17.9, 11.9, 12, 2200],
  [
    "05701",
    'Akro-Mils 05701 11"x6-3/8"x4-1/8"',
    "05701",
    10.9,
    6.275,
    4.125,
    600,
  ],
  [
    "05702",
    'Akro-Mils 05702 11"x6-3/8"x6-3/8"',
    "05702",
    10.9,
    6.275,
    6.375,
    800,
  ],
  [
    "05703",
    'Akro-Mils 05703 17-3/8"x6-3/8"x6-3/8"',
    "05703",
    17.275,
    6.275,
    6.375,
    1100,
  ],
];

export const AKROMILS_PARTS: readonly Part[] = ROWS.map(
  ([key, name, sku, width, depth, height, amountCents]) =>
    ContainerPartSchema.parse({
      kind: "container",
      id: `akromils-${key}`,
      systemId: AKROMILS_SYSTEM.id,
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
