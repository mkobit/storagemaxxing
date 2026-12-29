import type { Part } from "@storagemaxxing/domain/Part";
import type { ParamSpecs } from "@storagemaxxing/domain/ParamSpec";
import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { validateParams } from "@storagemaxxing/catalog/validateParams";
import type { PartColor } from "@storagemaxxing/domain/Colors";
import type { PartLinks } from "@storagemaxxing/domain/PartLinks";
import type {
  CatalogPlacedPart,
  CustomPlacedPart,
  ParamValue,
  PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import { maxUm, minUm } from "@storagemaxxing/geometry/Micrometres";
import type { BomCatalog } from "./BomCatalog";
import type {
  BomCustomItem,
  BomDimensions,
  BomParam,
  BomItem,
  BomUnresolvedItem,
} from "./BomItem";
import { colorKey, normalizeColor, toBomLink, toBomPrice } from "./itemFacts";

const partDimensions = (part: Part): BomDimensions => {
  switch (part.kind) {
    case "container":
    case "holder":
      return part.size;
    case "divider":
      return {
        width: part.length ?? null,
        depth: part.thickness,
        height: part.height,
      };
    case "channel":
      return { width: part.width, depth: null, height: part.height };
    case "base":
      return { width: null, depth: null, height: part.thickness };
  }
};

const listParams = (
  params: Readonly<Record<string, ParamValue>>,
  specs: ParamSpecs,
): readonly BomParam[] =>
  Object.entries(params)
    .toSorted(([a], [b]) => (a < b ? -1 : Number(a > b)))
    .map(([key, value]) => ({
      key,
      value,
      ...(Object.hasOwn(specs, key) ? { kind: specs[key]?.kind } : {}),
    }));

const colorFields = (partColor: PartColor | undefined) =>
  partColor === undefined ? {} : { partColor };

const paramKey = (params: readonly BomParam[]) =>
  params.map(({ key, value }) => [key, value]);

const unresolvedItem = (
  placedPart: CatalogPlacedPart,
  reason: BomUnresolvedItem["reason"],
  partLinks: PartLinks,
): BomItem => {
  const { partId } = placedPart;
  const partColor = normalizeColor(placedPart.partColor);
  const params = listParams(placedPart.params ?? {}, {});
  return {
    kind: "unresolved",
    key: JSON.stringify([
      "unresolved",
      reason,
      partId,
      paramKey(params),
      colorKey(partColor),
    ]),
    name: partId,
    count: 1,
    price: { status: "unknown" },
    link: toBomLink(partLinks, partId, []),
    reason,
    partId,
    params,
    ...colorFields(partColor),
  };
};

const catalogItem = (
  placedPart: CatalogPlacedPart,
  catalog: BomCatalog,
  partLinks: PartLinks,
): BomItem => {
  const part = findPartById(catalog.parts, placedPart.partId);
  if (part === undefined) {
    return unresolvedItem(placedPart, "unknownPart", partLinks);
  }
  const validation = validateParams(part.params, placedPart.params);
  if (!validation.ok) {
    return unresolvedItem(placedPart, "invalidParams", partLinks);
  }
  const partColor = normalizeColor(placedPart.partColor);
  const params = listParams(validation.params, part.params);
  return {
    kind: "part",
    key: JSON.stringify([
      "part",
      part.id,
      paramKey(params),
      colorKey(partColor),
    ]),
    name: part.name,
    count: 1,
    price: toBomPrice(part.price),
    link: toBomLink(partLinks, part.id, part.links),
    partId: part.id,
    ...(part.sku === undefined ? {} : { sku: part.sku }),
    params,
    dimensions: partDimensions(part),
    evidence: part.evidence,
    ...colorFields(partColor),
  };
};

const customItem = (placedPart: CustomPlacedPart): BomCustomItem => {
  const { width, depth, height } = placedPart;
  const partColor = normalizeColor(placedPart.partColor);
  // A rotation exchanges width and depth, so both orders are one object.
  const dimensions = {
    width: maxUm(width, depth),
    depth: minUm(width, depth),
    height,
  };
  return {
    kind: "custom",
    key: JSON.stringify([
      "custom",
      dimensions.width,
      dimensions.depth,
      dimensions.height,
      colorKey(partColor),
    ]),
    name: "Custom container",
    count: 1,
    price: { status: "unknown" },
    link: null,
    source: "unspecified",
    dimensions,
    ...colorFields(partColor),
  };
};

/** The item of one placed part, with a count of 1. */
export const placedPartItem = (
  placedPart: PlacedPart,
  catalog: BomCatalog,
  partLinks: PartLinks,
): BomItem =>
  placedPart.kind === "custom"
    ? customItem(placedPart)
    : catalogItem(placedPart, catalog, partLinks);
