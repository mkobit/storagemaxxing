const CORE = ["geometry", "domain", "catalog"] as const;

/**
 * The packages that each package can import. `eslint.config.ts` enforces this
 * map, and `docs/core-architecture.md` gives the reasons. `assembly` and
 * `packer` are old packages that go away at the cutover.
 */
export const PACKAGE_IMPORTS: Readonly<Record<string, readonly string[]>> = {
  geometry: [],
  domain: ["geometry"],
  catalog: ["geometry", "domain"],
  "project-file": ["geometry", "domain"],
  fill: CORE,
  bom: CORE,
  commands: [...CORE, "fill"],
  assembly: ["geometry", "catalog"],
  packer: ["geometry", "catalog", "assembly"],
  store: [
    ...CORE,
    "project-file",
    "fill",
    "bom",
    "commands",
    "assembly",
    "packer",
  ],
};
