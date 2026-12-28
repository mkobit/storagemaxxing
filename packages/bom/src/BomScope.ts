import type { Scope } from "@storagemaxxing/domain/Scope";

/**
 * A BOM covers whole surfaces. An area has no BOM, because a grid and its
 * hardware belong to the surface and not to one area.
 */
export type BomScope = Exclude<Scope, { readonly kind: "area" }>;
