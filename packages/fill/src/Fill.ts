import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { Gap } from "@storagemaxxing/domain/Gap";
import type { PartId, SpaceId } from "@storagemaxxing/domain/Ids";
import { isKeptOnRefill } from "@storagemaxxing/domain/PlacedPart";
import { listScopeSpaces, type Project } from "@storagemaxxing/domain/Project";
import { listKeepAtLeastTotals, type Rule } from "@storagemaxxing/domain/Rules";
import type { Scope } from "@storagemaxxing/domain/Scope";
import {
  chosenBases,
  grantedClaims,
  isOnClaim,
  listBases,
  type BaseClaim,
} from "./BaseClaims";
import { partConflicts } from "./Conflicts";
import type { FillCatalog, FillSettings } from "./FillInput";
import {
  fillLayout,
  layoutGaps,
  type FillRequest,
  type SpaceFill,
} from "./FillLayout";
import { inventoryEffects } from "./InventoryEffects";
import { countEffects } from "./KeepCounts";
import { resolveParts } from "./KeptParts";
import { isGridKept, modelSpace, withoutReplaced } from "./SpaceModel";
import { isLimited, stockOf, type Stock } from "./Stock";
import { zoneConflicts } from "./ZoneConflicts";

/** A space, a group, or the project. */
export type FillScope = Exclude<Scope, { readonly kind: "zone" }>;

export type ScopeFill = {
  /** In project order. A space without a known space type is not in the list. */
  readonly spaces: readonly SpaceFill[];
  /**
   * The "keep at least" rules and the inventory counts that are not met after
   * all spaces.
   */
  readonly effects: readonly ConstraintEffect[];
};

const idsOf = (project: Project): readonly string[] =>
  project.spaces.flatMap(({ layout }) => [
    ...layout.placedParts.map((placedPart) => placedPart.id),
    ...layout.grids.flatMap(({ id, base }) =>
      base === undefined ? [id] : [id, base.id],
    ),
  ]);

const withFill = (project: Project, fill: SpaceFill): Project => ({
  ...project,
  spaces: project.spaces.map((space) =>
    space.id === fill.spaceId
      ? {
          ...space,
          layout: {
            ...space.layout,
            placedParts: fill.placedParts,
            grids: fill.grids,
          },
        }
      : space,
  ),
});

type Progress = {
  readonly project: Project;
  readonly spaces: readonly SpaceFill[];
  readonly stock: Stock;
};

type Input = {
  readonly catalog: FillCatalog;
  readonly settings: FillSettings;
};

const fillEach = (
  project: Project,
  spaceIds: readonly SpaceId[],
  input: Input,
  plan: Pick<FillRequest, "stock" | "claims" | "parts">,
): Progress =>
  spaceIds.reduce<Progress>(
    (progress, spaceId, index) => {
      const model = modelSpace(progress.project, spaceId);
      const original = project.spaces.find((item) => item.id === spaceId);
      if (model === null || original === undefined) return progress;
      const { fill, stock } = fillLayout({
        project: progress.project,
        model,
        input,
        replaced: original.layout.placedParts.filter(
          (placedPart) => !isKeptOnRefill(placedPart),
        ),
        replacedGrids: original.layout.grids.filter(
          (grid) => !isGridKept(grid, original.layout.placedParts),
        ),
        taken: new Set([...idsOf(project), ...idsOf(progress.project)]),
        stock: progress.stock,
        claims: plan.claims.filter((claim) =>
          spaceIds.slice(index).includes(claim.spaceId),
        ),
        parts: plan.parts,
      });
      return {
        project: withFill(progress.project, fill),
        spaces: [...progress.spaces, fill],
        stock,
      };
    },
    {
      project: withoutReplaced(project, spaceIds),
      spaces: [],
      stock: plan.stock,
    },
  );

/**
 * The parts that "keep at least" rules get when nothing else is placed. If fill
 * did not hold them, the mix of the first drawer could use the last part that a
 * rule on the third drawer needs.
 */
const heldForRules = (
  project: Project,
  spaceIds: readonly SpaceId[],
  input: Input,
  { stock, claims }: Pick<FillRequest, "stock" | "claims">,
): Stock["held"] => {
  const limited = listKeepAtLeastTotals(project.rules).filter((rule) =>
    stock.left.has(rule.content.partId),
  );
  if (limited.length === 0) return stock.held;
  const after = fillEach(project, spaceIds, input, {
    stock,
    claims,
    parts: "rules",
  });
  return new Map(
    limited.map(({ content: { partId } }): readonly [PartId, number] => [
      partId,
      (stock.left.get(partId) ?? 0) - (after.stock.left.get(partId) ?? 0),
    ]),
  );
};

/** Bases of the inventory that each mount of the part needs, or `[]`. */
const limitedBasesOf = (
  partId: PartId,
  { parts }: FillCatalog,
  stock: Stock,
): readonly PartId[] => {
  const part = findPartById(parts, partId);
  const mounts = part?.kind === "container" ? part.mounts : [];
  return mounts.every((mount) => mount.kind === "base")
    ? mounts
        .map((mount) => mount.basePartId)
        .filter((basePartId) => isLimited(stock, basePartId))
    : [];
};

/**
 * The bases that "keep at least" rules need for a part that can sit only on a
 * base, when nothing else is placed.
 */
const basesForRules = (
  project: Project,
  spaceIds: readonly SpaceId[],
  input: Input,
  { stock, claims }: Pick<FillRequest, "stock" | "claims">,
): readonly BaseClaim[] => {
  const needsBase = ({ content }: Rule) =>
    content.kind === "keepAtLeast" &&
    limitedBasesOf(content.partId, input.catalog, stock).length > 0;
  if (!project.rules.some(needsBase)) return [];
  const only = {
    ...project,
    rules: project.rules.filter(
      (rule) => rule.content.kind !== "keepAtLeast" || needsBase(rule),
    ),
  };
  const after = fillEach(only, spaceIds, input, {
    stock,
    claims,
    parts: "rules",
  });
  const before = [
    ...listBases(withoutReplaced(project, spaceIds), input.catalog),
    ...claims,
  ];
  return listBases(after.project, input.catalog).filter(
    (base) =>
      spaceIds.includes(base.spaceId) &&
      !before.some((other) => isOnClaim(other, base)),
  );
};

/**
 * Fill all parts. If a claim gets no base, for example because of a height
 * limit, the other places can have it.
 */
const fillWithClaims = (
  project: Project,
  spaceIds: readonly SpaceId[],
  input: Input,
  { stock, claims }: Pick<FillRequest, "stock" | "claims">,
): Progress => {
  const held = heldForRules(project, spaceIds, input, { stock, claims });
  const done = fillEach(project, spaceIds, input, {
    stock: { ...stock, held },
    claims,
    parts: "all",
  });
  const bases = listBases(done.project, input.catalog);
  const unused = grantedClaims(
    claims.filter(({ basePartId }) => isLimited(stock, basePartId)),
    stock.left,
  ).filter((claim) => !bases.some((base) => isOnClaim(base, claim)));
  return unused.length === 0
    ? done
    : fillWithClaims(project, spaceIds, input, {
        stock,
        claims: claims.filter((claim) => !unused.includes(claim)),
      });
};

/** Fill these spaces with no more of a part than the inventory has. */
const fillSpaces = (
  project: Project,
  spaceIds: readonly SpaceId[],
  input: Input,
): Progress => {
  const stock = stockOf(
    withoutReplaced(project, spaceIds),
    input.catalog.systems,
  );
  const chosen = chosenBases(project, spaceIds, input.catalog);
  const forRules = basesForRules(project, spaceIds, input, {
    stock,
    claims: chosen,
  });
  return fillWithClaims(project, spaceIds, input, {
    stock,
    claims: [...chosen, ...forRules],
  });
};

/** The counts, of a rule or of the inventory, that are not met. */
const unmetCounts = (
  project: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
): readonly ConstraintEffect[] => [
  ...countEffects(project, spaceIds, catalog),
  ...inventoryEffects(project, spaceIds, catalog.systems),
];

/**
 * Fill one space. A "keep at least" rule counts the parts that the other
 * spaces of its scope have now. Returns `null` for an unknown space or
 * space type.
 */
export const fillSpace = (
  project: Project,
  spaceId: SpaceId,
  catalog: FillCatalog,
  settings: FillSettings,
): SpaceFill | null => {
  const done = fillSpaces(project, [spaceId], { catalog, settings });
  const fill = done.spaces[0];
  return fill === undefined
    ? null
    : {
        ...fill,
        effects: [
          ...fill.effects,
          ...unmetCounts(done.project, [spaceId], catalog),
        ],
      };
};

/**
 * Fill these spaces in project order, so that a "keep at least" count goes
 * from one space to the next.
 */
export const fillSpaceList = (
  project: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
  settings: FillSettings,
): ScopeFill => {
  const ordered = project.spaces
    .map((space) => space.id)
    .filter((id) => spaceIds.includes(id));
  const done = fillSpaces(project, ordered, { catalog, settings });
  return {
    spaces: done.spaces,
    effects: unmetCounts(done.project, ordered, catalog),
  };
};

/** Fill the spaces of a scope in project order. */
export const fillScope = (
  project: Project,
  scope: FillScope,
  catalog: FillCatalog,
  settings: FillSettings,
): ScopeFill =>
  fillSpaceList(
    project,
    listScopeSpaces(project, scope).map((item) => item.id),
    catalog,
    settings,
  );

/** The problems of the saved layouts of these spaces, without a refill. */
export const layoutEffects = (
  project: Project,
  spaceIds: readonly SpaceId[],
  catalog: FillCatalog,
): readonly ConstraintEffect[] => [
  ...spaceIds.flatMap((spaceId) => {
    const model = modelSpace(project, spaceId);
    if (model === null) return [];
    const { placedParts, grids } = model.space.layout;
    const { parts } = resolveParts(placedParts, catalog, grids);
    return [
      ...partConflicts({ project, model, catalog, grids }, parts),
      ...zoneConflicts(model),
    ];
  }),
  ...unmetCounts(project, spaceIds, catalog),
];

/** The gaps of the saved layout of one space, without a refill. */
export const spaceGaps = (
  project: Project,
  spaceId: SpaceId,
  catalog: FillCatalog,
  settings: Pick<FillSettings, "includeIllustrative">,
): readonly Gap[] | null => {
  const model = modelSpace(project, spaceId);
  if (model === null) return null;
  const { placedParts, grids } = model.space.layout;
  return layoutGaps(
    {
      project,
      model,
      input: { catalog, settings: { idSeed: "", ...settings } },
    },
    placedParts,
    grids,
  );
};
