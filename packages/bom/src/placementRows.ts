import type { Part } from "@storagemaxxing/catalog/Part";
import type { ParamSpecs } from "@storagemaxxing/catalog/ParamSpec";
import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import { validateParams } from "@storagemaxxing/catalog/validateParams";
import type { PartColor } from "@storagemaxxing/domain/Colors";
import type { PartLinks } from "@storagemaxxing/domain/PartLinks";
import type {
  CatalogPlacement,
  CustomPlacement,
  ParamValue,
  Placement,
} from "@storagemaxxing/domain/Placement";
import { maxUm, minUm } from "@storagemaxxing/geometry/Micrometres";
import type { BomCatalog } from "./BomCatalog";
import type {
  BomCustomRow,
  BomDimensions,
  BomParam,
  BomRow,
  BomUnresolvedRow,
} from "./BomRow";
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

const unresolvedRow = (
  placement: CatalogPlacement,
  reason: BomUnresolvedRow["reason"],
  partLinks: PartLinks,
): BomRow => {
  const { partId } = placement;
  const partColor = normalizeColor(placement.partColor);
  const params = listParams(placement.params ?? {}, {});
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

const catalogRow = (
  placement: CatalogPlacement,
  catalog: BomCatalog,
  partLinks: PartLinks,
): BomRow => {
  const part = findPartById(catalog.parts, placement.partId);
  if (part === undefined) {
    return unresolvedRow(placement, "unknownPart", partLinks);
  }
  const validation = validateParams(part.params, placement.params);
  if (!validation.ok) {
    return unresolvedRow(placement, "invalidParams", partLinks);
  }
  const partColor = normalizeColor(placement.partColor);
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

const customRow = (placement: CustomPlacement): BomCustomRow => {
  const { width, depth, height } = placement;
  const partColor = normalizeColor(placement.partColor);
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

/** The row of one placement, with a count of 1. */
export const placementRow = (
  placement: Placement,
  catalog: BomCatalog,
  partLinks: PartLinks,
): BomRow =>
  placement.kind === "custom"
    ? customRow(placement)
    : catalogRow(placement, catalog, partLinks);
