import type { RbacService } from "./rbac.service.js";

export interface RbacContext {
  rbac: RbacService;
}

const globalForRbacContext = globalThis as unknown as {
  __VEPR_RBAC_CONTEXT__?: RbacContext;
};

/**
 * Binds the resolved RBAC services. Called once by the composition root.
 */
export function bindRbacContext(context: RbacContext): void {
  globalForRbacContext.__VEPR_RBAC_CONTEXT__ = context;
}

/**
 * Check whether RBAC context is currently bound.
 */
export function isRbacContextBound(): boolean {
  return globalForRbacContext.__VEPR_RBAC_CONTEXT__ !== undefined;
}

/**
 * Returns the bound RBAC services.
 *
 * @throws If the RBAC service provider has not booted yet.
 */
export function rbacContext(): RbacContext {
  const context = globalForRbacContext.__VEPR_RBAC_CONTEXT__;
  if (!context) {
    throw new Error(
      "[RBAC] Context is not bound. RbacServiceProvider must boot before the RBAC facades are used.",
    );
  }
  return context;
}
