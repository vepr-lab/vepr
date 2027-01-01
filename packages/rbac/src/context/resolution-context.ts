import type { ScopeRef } from "./scope.types.js";
import type { TenantId } from "./tenant.types.js";

export interface ResolutionContext {
  tenantId?: TenantId;
  scope?: ScopeRef;
  attributes?: Record<string, unknown>;
  correlationId?: string;
}

export function requireTenant(ctx: ResolutionContext): string {
  if (!ctx.tenantId) {
    throw new Error("MISSING_TENANT_CONTEXT");
  }
  return ctx.tenantId;
}
