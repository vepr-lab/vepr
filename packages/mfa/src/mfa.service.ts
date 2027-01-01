import { randomBytes } from "node:crypto";
import { ChallengeManager } from "./challenges/challenge-manager.js";
import { generateRecoveryCodes, hashCode } from "./crypto/recovery.js";
import { generateSecret, provisioningUri } from "./crypto/totp.js";
import { MfaDriverRegistry } from "./drivers/driver-registry.js";
import type {
  MfaFactorRecord,
  MfaPolicyContext,
  MfaRequireResult,
} from "./entities.js";
import { MfaFactor } from "./models/mfa-factor.model.js";
import { MfaRecoveryCode } from "./models/mfa-recovery-code.model.js";
import { MfaPolicyEngine } from "./policy/policy-engine.js";
import { MfaPolicyRegistry } from "./policy/policy-registry.js";
import { VerificationManager } from "./verification/verification-manager.js";

export interface MfaConfig {
  enabled?: boolean;
  drivers?: Record<string, any>;
  recoveryCodes?: { enabled?: boolean; count?: number };
  enrollment?: { gracePeriod?: number | null };
  verification?: { defaultTtl?: number };
  policies?: any[];
}

export class MfaService {
  public policyRegistry = new MfaPolicyRegistry();
  public driverRegistry = new MfaDriverRegistry();
  public policyEngine: MfaPolicyEngine;
  public challenges = new ChallengeManager();
  public verifications = new VerificationManager();

  constructor(public config: MfaConfig = {}) {
    this.policyEngine = new MfaPolicyEngine(this.policyRegistry.list());
  }

  async listFactors(userId: string): Promise<MfaFactorRecord[]> {
    const rows = await MfaFactor.where("user_id", userId).get();
    return rows.map((r) => r.toJSON() as any);
  }

  async enrollTotp(
    userId: string,
    account: string,
    issuer: string,
  ): Promise<{ factorId: string; secret: string; uri: string }> {
    const secret = generateSecret();
    const uri = provisioningUri(secret, account, issuer);
    const id = randomBytes(16).toString("hex");
    // encrypt secret via simple base64 (placeholder; real impl uses SECRET_CIPHER)
    const encrypted = Buffer.from(secret).toString("base64");
    await MfaFactor.create({
      id,
      userId,
      driverId: "totp",
      type: "totp",
      name: "TOTP",
      secretEncrypted: encrypted,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return { factorId: id, secret, uri };
  }

  async verifyTotpEnrollment(factorId: string, code: string): Promise<boolean> {
    const rec = await MfaFactor.find(factorId);
    if (!rec) return false;
    const j = rec.toJSON() as any;
    const secret = Buffer.from(
      j.secretEncrypted ?? j.secret_encrypted,
      "base64",
    ).toString();
    // lastCounter not tracked yet; simple verify
    const { verifyTotp } = await import("./crypto/totp.js");
    const res = verifyTotp(secret, code, { window: 1 });
    return res.valid;
  }

  async generateRecoveryCodes(userId: string, count = 10): Promise<string[]> {
    // invalidate previous
    await MfaRecoveryCode.where("user_id", userId).delete();
    const codes = generateRecoveryCodes(count);
    for (const c of codes) {
      await MfaRecoveryCode.create({
        id: randomBytes(16).toString("hex"),
        userId,
        codeHash: hashCode(c),
        usedAt: null,
        createdAt: new Date(),
      });
    }
    return codes;
  }

  async useRecoveryCode(userId: string, code: string): Promise<boolean> {
    const rows = await MfaRecoveryCode.where("user_id", userId).get();
    for (const r of rows) {
      const j = r.toJSON() as any;
      if (j.usedAt || j.used_at) continue;
      if (hashCode(code) === (j.codeHash ?? j.code_hash)) {
        await MfaRecoveryCode.where("id", j.id).update({ usedAt: new Date() });
        return true;
      }
    }
    return false;
  }

  async removeFactor(factorId: string): Promise<void> {
    await MfaFactor.destroy(factorId);
  }

  async require(params: {
    userId: string;
    sessionId: string;
    operation: string;
  }): Promise<MfaRequireResult> {
    const factors = await this.listFactors(params.userId);
    const context: MfaPolicyContext = {
      userId: params.userId,
      sessionId: params.sessionId,
      operation: params.operation,
      factors,
    };
    const policy = await this.policyEngine.resolve(context);
    // refresh providers list
    this.policyEngine = new MfaPolicyEngine(this.policyRegistry.list());

    if (!policy.required) {
      return { status: "not_required" };
    }

    // grace period
    if (
      policy.gracePeriodEndsAt &&
      policy.gracePeriodEndsAt.getTime() > Date.now() &&
      factors.length === 0
    ) {
      return {
        status: "enrollment_grace",
        allowedMethods: policy.allowedMethods,
        verificationTtl: policy.verificationTtl,
      };
    }

    if (factors.length === 0) {
      return {
        status: "enrollment_required",
        allowedMethods: policy.allowedMethods,
        verificationTtl: policy.verificationTtl,
      };
    }

    // check existing verification
    const v = await this.verifications.findValid(
      params.userId,
      params.sessionId,
      params.operation,
    );
    if (v) {
      const expiresAt = new Date(v.expiresAt ?? v.expires_at);
      if (expiresAt.getTime() > Date.now()) {
        return {
          status: "verified",
          allowedMethods: policy.allowedMethods,
          verificationTtl: policy.verificationTtl,
        };
      }
      return {
        status: "expired",
        allowedMethods: policy.allowedMethods,
        verificationTtl: policy.verificationTtl,
      };
    }

    // create challenge
    const driverId = policy.allowedMethods[0] ?? factors[0].driverId;
    const factor = factors.find((f) => f.driverId === driverId) ?? factors[0];
    const challenge = await this.challenges.create({
      userId: params.userId,
      sessionId: params.sessionId,
      operation: params.operation,
      driverId: factor.driverId,
      factorId: factor.id,
      ttlSeconds: policy.verificationTtl || 300,
    });
    return {
      status: "verification_required",
      challengeId: challenge.id,
      allowedMethods: policy.allowedMethods.length
        ? policy.allowedMethods
        : [factor.driverId],
      verificationTtl: policy.verificationTtl,
    };
  }

  async verifyChallenge(
    challengeId: string,
    response: string,
  ): Promise<boolean> {
    const ch = await this.challenges.get(challengeId);
    if (!ch) return false;
    const userId = ch.userId ?? ch.user_id;
    const sessionId = ch.sessionId ?? ch.session_id;
    const operation = ch.operation;
    const consumed = await this.challenges.consume(
      challengeId,
      userId,
      sessionId,
      operation,
    );
    if (!consumed) return false;
    // find factor
    const factorId = ch.factorId ?? ch.factor_id;
    if (!factorId) return false;
    const factorRec = await MfaFactor.find(factorId);
    if (!factorRec) return false;
    const fj = factorRec.toJSON() as any;
    const driverId = fj.driverId ?? fj.driver_id;
    if (driverId === "totp") {
      const secret = Buffer.from(
        fj.secretEncrypted ?? fj.secret_encrypted,
        "base64",
      ).toString();
      const { verifyTotp } = await import("./crypto/totp.js");
      const res = verifyTotp(secret, response, { window: 1 });
      if (!res.valid) return false;
    } else {
      // passkey/recovery handled separately; for now accept response truthy? require explicit
      return false;
    }
    await this.verifications.create({
      userId,
      sessionId,
      operation,
      method: driverId,
      driverId,
      factorId,
      ttlSeconds: 300,
    });
    return true;
  }
}
