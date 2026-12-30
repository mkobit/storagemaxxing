/**
 * The first plan of a new user: a chest with three drawers and one pack of 25
 * bins. It is an import document, so it goes through the same check as a file.
 */
export const EXAMPLE_DRAWERS = JSON.stringify({
  format: "storagemaxxing-import",
  version: 1,
  units: "in",
  systems: [
    {
      key: "drawer-organizers",
      name: "Drawer organizers",
      sizesFrom: "listing",
      parts: [
        { key: "9x6", name: "9 × 6 bin", width: 9, depth: 6, height: 1.8 },
        { key: "9x3", name: "9 × 3 bin", width: 9, depth: 3, height: 1.8 },
        { key: "6x3", name: "6 × 3 bin", width: 6, depth: 3, height: 1.8 },
        { key: "3x3", name: "3 × 3 bin", width: 3, depth: 3, height: 1.8 },
      ],
      packs: [
        {
          key: "25-pack",
          name: "Pack of 25",
          contents: { "9x6": 3, "9x3": 6, "6x3": 8, "3x3": 8 },
        },
      ],
    },
  ],
  inventory: [
    { system: "drawer-organizers", pack: "25-pack", count: 1, have: false },
  ],
  spaces: [
    {
      name: "Drawer",
      group: "Chest",
      count: 3,
      height: 6,
      outline: { shape: "rectangle", width: 24, depth: 15.75 },
    },
  ],
});
