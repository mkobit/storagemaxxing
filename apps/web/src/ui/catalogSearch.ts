import type { BinSpec } from "@storagemaxxing/catalog/bin";

const digitsOnly = (value: string): string => value.replace(/[^0-9]/g, "");

const stripNonAlnum = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

const isAlnumCode = (code: number): boolean =>
  (code >= 48 && code <= 57) || (code >= 97 && code <= 122);

const isWordBoundaryAt = (text: string, index: number): boolean =>
  index === 0 || !isAlnumCode(text.charCodeAt(index - 1));

/**
 * Computes Optimal String Alignment (restricted Damerau-Levenshtein) distance
 * between two short lowercase strings without mutating arrays.
 */
const damerauLevenshtein = (
  a: string,
  b: string,
  maxDistance: number,
): number => {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const initialRow: readonly number[] = Array.from(
    { length: b.length + 1 },
    (_, j) => j,
  );
  const aIndices = Array.from({ length: a.length }, (_, idx) => idx + 1);
  const bIndices = Array.from({ length: b.length }, (_, idx) => idx + 1);

  const finalState = aIndices.reduce<{
    readonly prevPrev: readonly number[];
    readonly prev: readonly number[];
  }>(
    (state, i) => {
      const curr = bIndices.reduce<readonly number[]>(
        (row, j) => {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          const deletion = state.prev[j] + 1;
          const insertion = row[j - 1] + 1;
          const substitution = state.prev[j - 1] + cost;
          const transposition =
            i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
              ? state.prevPrev[j - 2] + 1
              : Number.POSITIVE_INFINITY;
          return [
            ...row,
            Math.min(deletion, insertion, substitution, transposition),
          ];
        },
        [i],
      );
      return { prevPrev: state.prev, prev: curr };
    },
    { prevPrev: initialRow, prev: initialRow },
  );

  return finalState.prev[b.length];
};

type SubsequenceResult = {
  readonly matched: boolean;
  readonly firstIndex: number;
  readonly lastIndex: number;
  readonly consecutiveCount: number;
  readonly wordStartCount: number;
};

type SubseqState = {
  readonly needleIdx: number;
  readonly hayIdx: number;
  readonly firstIndex: number;
  readonly lastIndex: number;
  readonly prevMatchIdx: number;
  readonly consecutiveCount: number;
  readonly wordStartCount: number;
};

const matchSubsequence = (
  needle: string,
  haystack: string,
): SubsequenceResult | undefined => {
  if (needle.length === 0 || needle.length > haystack.length) return undefined;

  const step = (state: SubseqState): SubsequenceResult | undefined => {
    if (state.needleIdx === needle.length) {
      return {
        matched: true,
        firstIndex: state.firstIndex,
        lastIndex: state.lastIndex,
        consecutiveCount: state.consecutiveCount,
        wordStartCount: state.wordStartCount,
      };
    }
    if (state.hayIdx >= haystack.length) return undefined;

    const foundIdx = haystack.indexOf(needle[state.needleIdx], state.hayIdx);
    if (foundIdx === -1) return undefined;

    const isConsecutive =
      state.prevMatchIdx !== -1 && foundIdx === state.prevMatchIdx + 1;

    return step({
      needleIdx: state.needleIdx + 1,
      hayIdx: foundIdx + 1,
      firstIndex: state.firstIndex === -1 ? foundIdx : state.firstIndex,
      lastIndex: foundIdx,
      prevMatchIdx: foundIdx,
      consecutiveCount: isConsecutive
        ? state.consecutiveCount + 1
        : state.consecutiveCount,
      wordStartCount: isWordBoundaryAt(haystack, foundIdx)
        ? state.wordStartCount + 1
        : state.wordStartCount,
    });
  };

  return step({
    needleIdx: 0,
    hayIdx: 0,
    firstIndex: -1,
    lastIndex: -1,
    prevMatchIdx: -1,
    consecutiveCount: 0,
    wordStartCount: 0,
  });
};

const scoreCompactField = (
  normField: string,
  compactField: string,
  compactQuery: string,
): number | undefined => {
  if (compactQuery.length === 0) return undefined;
  if (compactField === compactQuery) return 9500;
  if (compactField.startsWith(compactQuery)) {
    return 7500 - (compactField.length - compactQuery.length);
  }
  const compactSubIdx = compactField.indexOf(compactQuery);
  if (compactSubIdx !== -1) {
    return (
      5500 - compactSubIdx - (compactField.length - compactQuery.length) * 0.1
    );
  }
  const subseq = matchSubsequence(compactQuery, normField);
  if (!subseq) return undefined;
  const spanPenalty =
    subseq.lastIndex - subseq.firstIndex - compactQuery.length;
  return (
    4000 +
    subseq.consecutiveCount * 15 +
    subseq.wordStartCount * 20 -
    subseq.firstIndex -
    spanPenalty * 2
  );
};

const scoreSingleField = (
  field: string,
  normalizedQuery: string,
  compactQuery: string,
): number | undefined => {
  const normField = field.toLowerCase();
  if (normField === normalizedQuery) return 10000;
  if (normField.startsWith(normalizedQuery)) {
    return 8000 - (normField.length - normalizedQuery.length);
  }
  const subIdx = normField.indexOf(normalizedQuery);
  if (subIdx !== -1) {
    const boundaryBonus = isWordBoundaryAt(normField, subIdx) ? 200 : 0;
    return (
      6000 +
      boundaryBonus -
      subIdx -
      (normField.length - normalizedQuery.length) * 0.1
    );
  }
  return scoreCompactField(normField, stripNonAlnum(field), compactQuery);
};

const maxAllowedEdits = (tokenLength: number): number => {
  if (tokenLength <= 2) return 0;
  if (tokenLength <= 5) return 1;
  return Math.min(2, Math.floor(tokenLength / 4));
};

const scoreTypoMatch = (
  queryToken: string,
  targetToken: string,
): number | undefined => {
  const maxEdits = maxAllowedEdits(queryToken.length);
  if (maxEdits === 0) return undefined;

  const queryDigits = digitsOnly(queryToken);
  const candidateSlices: readonly string[] = [
    targetToken,
    ...(targetToken.length > queryToken.length
      ? [
          targetToken.slice(0, queryToken.length),
          targetToken.slice(0, queryToken.length + 1),
        ]
      : []),
  ];

  const bestDistance = candidateSlices.reduce<number | undefined>(
    (best, slice) => {
      // Keep numeric identifiers and dimensions exact so e.g. "gf113" never matches "gf114".
      if (digitsOnly(slice) !== queryDigits) return best;
      const dist = damerauLevenshtein(queryToken, slice, maxEdits);
      if (dist > maxEdits) return best;
      return best === undefined || dist < best ? dist : best;
    },
    undefined,
  );

  if (bestDistance === undefined) return undefined;
  return (
    160 - bestDistance * 50 - (targetToken.length - queryToken.length) * 0.1
  );
};

const scoreTokenAgainstTarget = (
  queryToken: string,
  targetToken: string,
): number | undefined => {
  if (targetToken === queryToken) return 500;
  if (targetToken.startsWith(queryToken)) {
    return 400 - (targetToken.length - queryToken.length);
  }
  const subIdx = targetToken.indexOf(queryToken);
  if (subIdx !== -1) return 300 - subIdx;

  if (queryToken.length >= 2) {
    const subseq = matchSubsequence(queryToken, targetToken);
    if (subseq) {
      const span = subseq.lastIndex - subseq.firstIndex - queryToken.length;
      return 220 + subseq.consecutiveCount * 10 - span;
    }
  }

  return scoreTypoMatch(queryToken, targetToken);
};

const extractTargetTokens = (text: string): readonly string[] => {
  const lower = text.toLowerCase();
  const whitespaceTokens = lower
    .split(/\s+/)
    .map(stripNonAlnum)
    .filter((t) => t.length > 0);
  const alnumTokens = lower.split(/[^a-z0-9]+/).filter((t) => t.length > 0);
  return Array.from(new Set([...alnumTokens, ...whitespaceTokens]));
};

const scoreTokenizedMatch = (
  item: BinSpec,
  queryTokens: readonly string[],
): number | undefined => {
  if (queryTokens.length === 0) return undefined;

  const targetTokens = [
    ...extractTargetTokens(item.sku),
    ...extractTargetTokens(item.name),
  ];

  const tokenScores = queryTokens.map((qt) =>
    targetTokens.reduce<number | undefined>((best, tt) => {
      const score = scoreTokenAgainstTarget(qt, tt);
      if (score === undefined) return best;
      return best === undefined || score > best ? score : best;
    }, undefined),
  );

  if (tokenScores.some((s) => s === undefined)) return undefined;

  const totalScore = tokenScores.reduce<number>((sum, s) => sum + (s ?? 0), 0);
  return 2000 + totalScore / queryTokens.length;
};

/**
 * Scores a catalog item against a normalized search query.
 * Higher scores indicate stronger relevance; `undefined` means no match.
 */
export const scoreCatalogItem = (
  item: BinSpec,
  query: string,
): number | undefined => {
  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery === "") return 0;

  const compactQuery = stripNonAlnum(normalizedQuery);
  const nameScore = scoreSingleField(item.name, normalizedQuery, compactQuery);
  const skuScore = scoreSingleField(item.sku, normalizedQuery, compactQuery);

  const directBest =
    nameScore !== undefined && skuScore !== undefined
      ? Math.max(nameScore, skuScore)
      : (nameScore ?? skuScore);

  if (directBest !== undefined) return directBest;

  const queryTokens = normalizedQuery
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
  return scoreTokenizedMatch(item, queryTokens);
};

/**
 * Filters and ranks catalog items by fuzzy relevance against name and SKU.
 * Empty/whitespace queries return `items` in their original order.
 */
export const filterCatalogItems = (
  items: readonly BinSpec[],
  query: string,
): readonly BinSpec[] => {
  if (query.trim() === "") return items;

  return items
    .map((item, index) => ({
      item,
      index,
      score: scoreCatalogItem(item, query),
    }))
    .filter(
      (
        entry,
      ): entry is {
        readonly item: BinSpec;
        readonly index: number;
        readonly score: number;
      } => entry.score !== undefined,
    )
    .toSorted((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
};
