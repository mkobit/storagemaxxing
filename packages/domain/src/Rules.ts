import { z } from "zod";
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

/** Discriminated union of what a scoped rule says. */
export const RuleContentSchema = z.discriminatedUnion("kind", [
  AllowedSystemsContentSchema,
  KeepAtLeastContentSchema,
]);

export type RuleContent = z.infer<typeof RuleContentSchema>;

/** Hard or soft rule bound to a {@link Scope}. */
export const RuleSchema = z
  .object({
    id: RuleIdSchema,
    scope: ScopeSchema,
    strength: RuleStrengthSchema,
    content: RuleContentSchema,
    label: z.string().min(1).optional(),
  })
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

const nearestSystems = (
  rules: readonly Rule[],
  context: ScopeContext,
  strength: RuleStrength,
): readonly SystemId[] | null =>
  resolveNearestScoped(
    rules.filter(isAllowedSystems).filter((c) => c.strength === strength),
    context,
  )?.content.systemIds ?? null;

/**
 * The systems that the nearest hard `allowedSystems` rule permits, or `null`
 * when no hard rule applies. Soft rules have no effect here.
 */
export const resolveAllowedSystems = (
  rules: readonly Rule[],
  context: ScopeContext,
): readonly SystemId[] | null => nearestSystems(rules, context, "hard");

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
  (nearestSystems(rules, context, "soft") ?? []).filter((id) =>
    isSystemAllowed(rules, context, id),
  );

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
