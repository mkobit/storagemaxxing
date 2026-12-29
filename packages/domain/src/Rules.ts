import { z } from "zod";
import { MicrometresSchema } from "@storagemaxxing/geometry/Micrometres";
import {
  RuleIdSchema,
  PartIdSchema,
  SystemIdSchema,
  type SystemId,
} from "./Ids";
import { isSameData } from "./SameData";
import {
  resolveNearestScoped,
  scopeMatchesContext,
  ScopeSchema,
  type ScopeContext,
} from "./Scope";

export const RuleStrengthSchema = z.enum(["hard", "soft"]);
export type RuleStrength = z.infer<typeof RuleStrengthSchema>;

export const AllowedSystemsContentSchema = z
  .object({
    kind: z.literal("allowedSystems"),
    systemIds: z.array(SystemIdSchema).readonly(),
  })
  .readonly();

export const KeepAtLeastContentSchema = z
  .object({
    kind: z.literal("keepAtLeast"),
    partId: PartIdSchema,
    count: z.number().int().positive(),
  })
  .readonly();

const MaxHeightContentSchema = z
  .object({
    kind: z.literal("maxHeight"),
    /** From the space. A part that touches the scope cannot be higher. */
    maxHeight: MicrometresSchema.refine((v) => v >= 0, {
      message: "Maximum height must be 0 or more",
    }),
  })
  .readonly();

/** Fill puts no part here. It is a choice, as the allowed systems are. */
const LeaveOpenContentSchema = z
  .object({ kind: z.literal("leaveOpen") })
  .readonly();

/**
 * Discriminated union of what a scoped rule says. All limits (`maxHeight`)
 * apply together. For a choice (`allowedSystems`, `leaveOpen`), the nearest
 * scope wins. All quantities (`keepAtLeast`) apply.
 */
export const RuleContentSchema = z.discriminatedUnion("kind", [
  AllowedSystemsContentSchema,
  KeepAtLeastContentSchema,
  MaxHeightContentSchema,
  LeaveOpenContentSchema,
]);

export type RuleContent = z.infer<typeof RuleContentSchema>;

/** Only a systems rule or a quantity rule can be a preference. */
export const canBeSoft = ({ kind }: RuleContent): boolean =>
  kind === "allowedSystems" || kind === "keepAtLeast";

/** Hard or soft rule bound to a {@link Scope}. */
export const RuleSchema = z
  .object({
    id: RuleIdSchema,
    scope: ScopeSchema,
    strength: RuleStrengthSchema,
    content: RuleContentSchema,
    label: z.string().min(1).optional(),
  })
  .refine(
    ({ strength, content }) => strength === "hard" || canBeSoft(content),
    {
      message: "This kind of rule is always hard",
    },
  )
  .readonly();

export type Rule = z.infer<typeof RuleSchema>;

/** Return all rules whose scope matches `context`. */
export const resolveEffectiveRules = (
  rules: readonly Rule[],
  context: ScopeContext,
): readonly Rule[] =>
  rules.filter((c) => scopeMatchesContext(c.scope, context));

type RuleOf<K extends RuleContent["kind"]> = Rule & {
  readonly content: Extract<RuleContent, { readonly kind: K }>;
};

export type KeepAtLeastRule = RuleOf<"keepAtLeast">;

const isAllowedSystems = (c: Rule): c is RuleOf<"allowedSystems"> =>
  c.content.kind === "allowedSystems";

const isKeepAtLeast = (c: Rule): c is KeepAtLeastRule =>
  c.content.kind === "keepAtLeast";

export type MaxHeightRule = RuleOf<"maxHeight">;

const isMaxHeight = (c: Rule): c is MaxHeightRule =>
  c.content.kind === "maxHeight";

export const listMaxHeights = (
  rules: readonly Rule[],
): readonly MaxHeightRule[] => rules.filter(isMaxHeight);

type HardChoice = RuleOf<"allowedSystems"> | RuleOf<"leaveOpen">;

const isHardChoice = (c: Rule): c is HardChoice =>
  c.strength === "hard" &&
  (c.content.kind === "allowedSystems" || c.content.kind === "leaveOpen");

/**
 * The hard choice in force: the nearest rule that permits systems or that
 * leaves the place open. A soft rule does not change it.
 */
export const resolveHardChoice = (
  rules: readonly Rule[],
  context: ScopeContext,
): HardChoice | null =>
  resolveNearestScoped(rules.filter(isHardChoice), context);

/**
 * The systems that the hard choice in force permits, or `null` when there is
 * none. A place to leave open permits no system.
 */
export const resolveAllowedSystems = (
  rules: readonly Rule[],
  context: ScopeContext,
): readonly SystemId[] | null => {
  const content = resolveHardChoice(rules, context)?.content;
  if (content === undefined) return null;
  return content.kind === "leaveOpen" ? [] : content.systemIds;
};

/** True when no hard rule excludes `systemId`. */
export const isSystemAllowed = (
  rules: readonly Rule[],
  context: ScopeContext,
  systemId: SystemId,
): boolean => resolveAllowedSystems(rules, context)?.includes(systemId) ?? true;

/**
 * The order of preference from the nearest soft `allowedSystems` rule, without
 * the systems that a hard rule excludes. Empty when there is no preference.
 */
export const resolvePreferredSystems = (
  rules: readonly Rule[],
  context: ScopeContext,
): readonly SystemId[] =>
  (
    resolveNearestScoped(
      rules.filter(isAllowedSystems).filter((c) => c.strength === "soft"),
      context,
    )?.content.systemIds ?? []
  ).filter((id) => isSystemAllowed(rules, context, id));

/**
 * The permitted members of `systemIds` in the order to try them: preferred
 * systems first, then the others in the order of the caller.
 */
export const orderSystemsByPreference = (
  rules: readonly Rule[],
  context: ScopeContext,
  systemIds: readonly SystemId[],
): readonly SystemId[] => {
  const allowed = systemIds.filter((id) => isSystemAllowed(rules, context, id));
  const preferred = resolvePreferredSystems(rules, context).filter((id) =>
    allowed.includes(id),
  );
  return [...new Set([...preferred, ...allowed])];
};

const replaces = (later: KeepAtLeastRule, earlier: KeepAtLeastRule): boolean =>
  later.strength === earlier.strength &&
  later.content.partId === earlier.content.partId &&
  isSameData(later.scope, earlier.scope);

/**
 * The `keepAtLeast` rules in force. Each `count` is a total for all the spaces
 * of the `scope` of the rule, not a count for each space. Rules with different
 * scopes apply together. With the same scope, strength, and part, the later rule
 * wins.
 */
export const listKeepAtLeastTotals = (
  rules: readonly Rule[],
): readonly KeepAtLeastRule[] => {
  const quantities = rules.filter(isKeepAtLeast);
  return quantities.filter(
    (rule, index) =>
      !quantities.slice(index + 1).some((later) => replaces(later, rule)),
  );
};
