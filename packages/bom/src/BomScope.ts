import type { Scope } from "@storagemaxxing/domain/Scope";

/**
 * A BOM covers whole spaces. A zone has no BOM, because a grid and its
 * hardware belong to the space and not to one zone.
 */
export type BomScope = Exclude<Scope, { readonly kind: "zone" }>;
