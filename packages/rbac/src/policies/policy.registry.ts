import type { Policy } from "./policy.types.js";

const policies = new Map<string, Policy>();

export function registerPolicy(policy: Policy): void {
  if (policies.has(policy.id)) {
    throw new Error(`Policy already registered: ${policy.id}`);
  }
  policies.set(policy.id, policy);
}

export function unregisterPolicy(id: string): boolean {
  return policies.delete(id);
}

export function listPolicies(): Policy[] {
  return Array.from(policies.values()).sort(
    (a, b) => (b.priority ?? 0) - (a.priority ?? 0),
  );
}

export function clearPolicies(): void {
  policies.clear();
}
