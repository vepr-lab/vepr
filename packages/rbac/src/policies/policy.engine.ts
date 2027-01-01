import { listPolicies } from "./policy.registry.js";
import type { PolicyContext, PolicyResult } from "./policy.types.js";

export interface PolicyEvaluationOutcome {
  effect: "allow" | "deny" | "neutral";
  reason?: string;
  applied: string[];
  errors: string[];
}

export async function evaluatePolicies(
  ctx: PolicyContext,
  timeoutMs: number = 5000,
): Promise<PolicyEvaluationOutcome> {
  const applied: string[] = [];
  const errors: string[] = [];
  let hasAllow = false;
  let hasDeny = false;
  let denyReason: string | undefined;
  let allowReason: string | undefined;

  const policies = listPolicies();

  for (const policy of policies) {
    try {
      const result: PolicyResult = await Promise.race([
        Promise.resolve(policy.evaluate(ctx)),
        new Promise<PolicyResult>((_, reject) =>
          setTimeout(() => reject(new Error("POLICY_TIMEOUT")), timeoutMs),
        ),
      ]);
      applied.push(policy.id);
      if (result.effect === "deny") {
        hasDeny = true;
        if (!denyReason) denyReason = result.reason;
      } else if (result.effect === "allow") {
        hasAllow = true;
        if (!allowReason) allowReason = result.reason;
      }
    } catch (err: any) {
      errors.push(`${policy.id}: ${err?.message ?? err}`);
      // fail closed
      hasDeny = true;
      if (!denyReason) denyReason = "POLICY_ERROR";
    }
  }

  if (hasDeny) {
    return {
      effect: "deny",
      reason: denyReason ?? "POLICY_DENY",
      applied,
      errors,
    };
  }
  if (hasAllow) {
    return { effect: "allow", reason: allowReason, applied, errors };
  }
  return { effect: "neutral", applied, errors };
}
