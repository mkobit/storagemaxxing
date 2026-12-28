import { z } from "zod";
import {
  ConstraintIdSchema,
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

export const ConstraintStrengthSchema = z.enum(["hard", "soft"]);
export type ConstraintStrength = z.infer<typeof ConstraintStrengthSchema>;

export const AllowedSystemsRuleSchema = z
  .object({
    kind: z.literal("allowedSystems"),
    systemIds: z.array(SystemIdSchema).readonly(),
  })
  .readonly();

export const KeepAtLeastRuleSchema = z
  .object({
    kind: z.literal("keepAtLeast"),
    partId: PartIdSchema,
    count: z.number().int().positive(),
  })
  .readonly();

/** Discriminated union of scoped planning constraint rules. */
export const ConstraintRuleSchema = z.discriminatedUnion("kind", [
  AllowedSystemsRuleSchema,
  KeepAtLeastRuleSchema,
]);

export type ConstraintRule = z.infer<typeof ConstraintRuleSchema>;

/** Hard or soft rule bound to a {@link Scope}. */
export const ConstraintSchema = z
  .object({
    id: ConstraintIdSchema,
    scope: ScopeSchema,
    strength: ConstraintStrengthSchema,
    rule: ConstraintRuleSchema,
    label: z.string().min(1).optional(),
  })
  .readonly();

export type Constraint = z.infer<typeof ConstraintSchema>;

/** Return all constraints whose scope matches `context`. */
export const resolveEffectiveConstraints = (
  constraints: readonly Constraint[],
  context: ScopeContext,
): readonly Constraint[] =>
  constraints.filter((c) => scopeMatchesContext(c.scope, context));

type ConstraintOf<K extends ConstraintRule["kind"]> = Constraint & {
  readonly rule: Extract<ConstraintRule, { readonly kind: K }>;
};

export type KeepAtLeastConstraint = ConstraintOf<"keepAtLeast">;

const isAllowedSystems = (c: Constraint): c is ConstraintOf<"allowedSystems"> =>
  c.rule.kind === "allowedSystems";

const isKeepAtLeast = (c: Constraint): c is KeepAtLeastConstraint =>
  c.rule.kind === "keepAtLeast";

const nearestSystems = (
  constraints: readonly Constraint[],
  context: ScopeContext,
  strength: ConstraintStrength,
): readonly SystemId[] | null =>
  resolveNearestScoped(
    constraints.filter(isAllowedSystems).filter((c) => c.strength === strength),
    context,
  )?.rule.systemIds ?? null;

/**
 * The systems that the nearest hard `allowedSystems` rule permits, or `null`
 * when no hard rule applies. Soft rules have no effect here.
 */
export const resolveAllowedSystems = (
  constraints: readonly Constraint[],
  context: ScopeContext,
): readonly SystemId[] | null => nearestSystems(constraints, context, "hard");

/** True when no hard rule excludes `systemId`. */
export const isSystemAllowed = (
  constraints: readonly Constraint[],
  context: ScopeContext,
  systemId: SystemId,
): boolean =>
  resolveAllowedSystems(constraints, context)?.includes(systemId) ?? true;

/**
 * The order of preference from the nearest soft `allowedSystems` rule, without
 * the systems that a hard rule excludes. Empty when there is no preference.
 */
export const resolvePreferredSystems = (
  constraints: readonly Constraint[],
  context: ScopeContext,
): readonly SystemId[] =>
  (nearestSystems(constraints, context, "soft") ?? []).filter((id) =>
    isSystemAllowed(constraints, context, id),
  );

/**
 * The permitted members of `systemIds` in the order to try them: preferred
 * systems first, then the others in the order of the caller.
 */
export const orderSystemsByPreference = (
  constraints: readonly Constraint[],
  context: ScopeContext,
  systemIds: readonly SystemId[],
): readonly SystemId[] => {
  const allowed = systemIds.filter((id) =>
    isSystemAllowed(constraints, context, id),
  );
  const preferred = resolvePreferredSystems(constraints, context).filter((id) =>
    allowed.includes(id),
  );
  return [...new Set([...preferred, ...allowed])];
};

const replaces = (
  later: KeepAtLeastConstraint,
  earlier: KeepAtLeastConstraint,
): boolean =>
  later.strength === earlier.strength &&
  later.rule.partId === earlier.rule.partId &&
  isSameData(later.scope, earlier.scope);

/**
 * The `keepAtLeast` rules in force. Each `count` is a total for all the surfaces
 * of the `scope` of the rule, not a count for each surface. Rules with different
 * scopes apply together. With the same scope, strength, and part, the later rule
 * wins.
 */
export const listKeepAtLeastTotals = (
  constraints: readonly Constraint[],
): readonly KeepAtLeastConstraint[] => {
  const rules = constraints.filter(isKeepAtLeast);
  return rules.filter(
    (rule, index) =>
      !rules.slice(index + 1).some((later) => replaces(later, rule)),
  );
};
