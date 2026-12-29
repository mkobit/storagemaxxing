import type { CatalogLink } from "@storagemaxxing/domain/CatalogLink";
import type { CatalogPrice } from "@storagemaxxing/domain/CatalogPrice";
import { HexColorSchema, type PartColor } from "@storagemaxxing/domain/Colors";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { PartLinks } from "@storagemaxxing/domain/PartLinks";
import type { BomLink, BomPrice } from "./BomItem";

export const toBomPrice = (price: CatalogPrice | undefined): BomPrice =>
  price === undefined
    ? { status: "unknown" }
    : {
        status: price.status,
        unitCents: price.amountCents,
        currency: price.currency,
      };

/** The first catalog link. */
export const toCatalogLink = ([
  first,
]: readonly CatalogLink[]): BomLink | null =>
  first === undefined
    ? null
    : {
        source: "catalog",
        url: first.url,
        label: first.label,
        kind: first.kind,
      };

/** The user link, or else the first catalog link. */
export const toBomLink = (
  partLinks: PartLinks,
  id: PartId,
  links: readonly CatalogLink[],
): BomLink | null => {
  const own = Object.hasOwn(partLinks, id) ? partLinks[id] : undefined;
  return own === undefined
    ? toCatalogLink(links)
    : { source: "user", url: own };
};

const longHex = (color: string): string =>
  color.length === 4
    ? `#${[...color.slice(1)].map((c) => c + c).join("")}`
    : color;

/** One spelling for each color, so that equal colors give one item. */
export const normalizeColor = (
  partColor: PartColor | undefined,
): PartColor | undefined =>
  partColor === undefined
    ? undefined
    : {
        ...partColor,
        color: HexColorSchema.parse(longHex(partColor.color.toLowerCase())),
      };

/** The fields of a color that identify an item. No color sorts first. */
export const colorKey = (
  partColor: PartColor | undefined,
): readonly string[] => [partColor?.color ?? "", partColor?.name ?? ""];
