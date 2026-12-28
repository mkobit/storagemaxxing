import type { HardwareRule } from "@storagemaxxing/catalog/HardwareRule";
import type { BomNotice, BomRuleOwner } from "./BomNotice";

export const unevaluatedRuleNotices = (
  owner: BomRuleOwner,
  rules: readonly HardwareRule[],
): readonly BomNotice[] =>
  rules.map((rule) => ({
    ...owner,
    kind: "ruleNotEvaluated",
    ruleKind: rule.kind,
    itemId: rule.item.id,
  }));
