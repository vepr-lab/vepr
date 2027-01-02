import type {
  MfaPolicy,
  MfaPolicyContext,
  MfaPolicyProvider,
} from "../entities.js";

export class MfaPolicyProviderImpl implements MfaPolicyProvider {
  readonly id = "vepr:mfa:default";
  constructor(private cfg: any) {}

  async resolve(context: MfaPolicyContext): Promise<MfaPolicy | null> {
    const enabled = this.cfg?.enabled ?? false;
    if (!enabled) {
      return { required: false, allowedMethods: [], verificationTtl: 0 };
    }
    const required = this.cfg?.required ?? false;
    const methods =
      this.cfg?.allowedMethods ??
      Object.keys(this.cfg?.drivers ?? {}).filter(
        (k) => this.cfg.drivers[k]?.enabled !== false,
      );
    const ttl =
      this.cfg?.verification?.ttlByOperation?.[context.operation] ??
      this.cfg?.verification?.defaultTtl ??
      300;
    const grace = this.cfg?.enrollment?.gracePeriod ?? null;
    let gracePeriodEndsAt: Date | null = null;
    if (grace && context.factors.length === 0) {
      gracePeriodEndsAt = new Date(Date.now() + grace * 1000);
    }
    if (
      !required &&
      !this.cfg?.requireForOperations?.includes?.(context.operation)
    ) {
      // optional: not required unless operation listed
      if (!this.cfg?.requireForOperations?.includes?.(context.operation)) {
        return {
          required: false,
          allowedMethods: methods,
          verificationTtl: ttl,
        };
      }
    }
    const opRequired =
      Array.isArray(this.cfg?.requireForOperations) &&
      this.cfg.requireForOperations.includes(context.operation);
    return {
      required: required || opRequired,
      allowedMethods: methods,
      verificationTtl: ttl,
      reason: required
        ? "mfa required by policy"
        : opRequired
          ? "mfa required for operation"
          : undefined,
      gracePeriodEndsAt,
    };
  }
}
