import type {
  MfaPolicy,
  MfaPolicyContext,
  MfaPolicyProvider,
} from "../entities.js";

export class MfaPolicyEngine {
  constructor(private providers: MfaPolicyProvider[]) {}

  async resolve(context: MfaPolicyContext): Promise<MfaPolicy> {
    const results: MfaPolicy[] = [];
    for (const provider of this.providers) {
      try {
        const r = await provider.resolve(context);
        if (r) results.push(r);
      } catch {
        // fail-closed: treat provider error as required
        return {
          required: true,
          allowedMethods: [],
          verificationTtl: 0,
          reason: `policy provider error: ${provider.id}`,
        };
      }
    }
    if (results.length === 0) {
      return { required: false, allowedMethods: [], verificationTtl: 0 };
    }
    // required: OR
    const required = results.some((r) => r.required);
    // allowedMethods: intersection
    let allowedMethods: string[] = results[0].allowedMethods;
    for (const r of results.slice(1)) {
      allowedMethods = allowedMethods.filter((m) =>
        r.allowedMethods.includes(m),
      );
    }
    // If any provider restricts methods and intersection empty -> conflict fail-closed
    const anyRestricts = results.some((r) => r.allowedMethods.length > 0);
    if (
      anyRestricts &&
      allowedMethods.length === 0 &&
      results.some((r) => r.allowedMethods.length > 0)
    ) {
      // conflict
      return {
        required: true,
        allowedMethods: [],
        verificationTtl: 0,
        reason: "policy method conflict",
      };
    }
    // verificationTtl: minimum among required? use min of provided (0 means not set -> ignore 0)
    const ttls = results.map((r) => r.verificationTtl).filter((t) => t > 0);
    const verificationTtl = ttls.length ? Math.min(...ttls) : 300;
    const reasons = results
      .map((r) => r.reason)
      .filter(Boolean)
      .join("; ");
    // grace period: earliest
    const graceDates = results
      .map((r) => r.gracePeriodEndsAt)
      .filter(Boolean) as Date[];
    const gracePeriodEndsAt = graceDates.length
      ? new Date(Math.min(...graceDates.map((d) => d.getTime())))
      : null;
    return {
      required,
      allowedMethods: allowedMethods.length
        ? allowedMethods
        : (results.find((r) => r.allowedMethods.length)?.allowedMethods ?? []),
      verificationTtl,
      reason: reasons || undefined,
      gracePeriodEndsAt,
    };
  }
}
