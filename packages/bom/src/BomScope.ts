import type { Scope } from "@storagemaxxing/domain/Scope";

/**
 * A BOM covers whole spaces. An area has no BOM, because a grid and its
 * hardware belong to the space and not to one area.
 */
export type BomScope = Exclude<Scope, { readonly kind: "area" }>;
