import { z } from "zod";
import {
  ConstraintIdSchema,
  PartIdSchema,
  SystemIdSchema,
  type SystemId,
} from "./Ids";
import {
  resolveNearestScoped,
  resolveRulesByKey,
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

/**
 * Resolve the active allowed-systems list using nearest-scope precedence
 * (`area > surface > group > project`). Returns `null` when unrestricted.
 */
export const resolveAllowedSystems = (
  constraints: readonly Constraint[],
  context: ScopeContext,
): readonly SystemId[] | null => {
  const allowedConstraints = constraints.filter(
    (
      c,
    ): c is Constraint & {
      readonly rule: {
        readonly kind: "allowedSystems";
        readonly systemIds: readonly SystemId[];
      };
    } => c.rule.kind === "allowedSystems",
  );
  const winner = resolveNearestScoped(allowedConstraints, context);
  return winner === null ? null : winner.rule.systemIds;
};

/** True when `systemId` is permitted under the nearest matching `allowedSystems` constraint. */
export const isSystemAllowed = (
  constraints: readonly Constraint[],
  context: ScopeContext,
  systemId: SystemId,
): boolean => {
  const allowed = resolveAllowedSystems(constraints, context);
  return allowed === null ? true : allowed.includes(systemId);
};

/** Resolve active `keepAtLeast` constraints with nearest-scope precedence per `partId`. */
export const resolveKeepAtLeastRules = (
  constraints: readonly Constraint[],
  context: ScopeContext,
): readonly Constraint[] => {
  const keepRules = constraints.filter((c) => c.rule.kind === "keepAtLeast");
  const byPart = resolveRulesByKey(keepRules, context, (c) =>
    c.rule.kind === "keepAtLeast" ? c.rule.partId : "",
  );
  return [...byPart.values()];
};
