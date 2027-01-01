import type { Token } from "@vepr/core";

export const MFA_SERVICE: Token<any> = Symbol.for("vepr:mfa:service");
export const MFA_CONFIG: Token<any> = Symbol.for("vepr:mfa:config");
export const MFA_DRIVER_REGISTRY: Token<any> = Symbol.for(
  "vepr:mfa:driver-registry",
);
export const MFA_POLICY_REGISTRY: Token<any> = Symbol.for(
  "vepr:mfa:policy-registry",
);
