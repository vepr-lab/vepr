import { randomBytes } from "node:crypto";
import { eventBus } from "@vepr/core";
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
  required?: boolean;
  allowedMethods?: string[];
  requireForOperations?: string[];
  drivers?: Record<string, any>;
  recoveryCodes?: { enabled?: boolean; count?: number };
  enrollment?: { gracePeriod?: number | null };
  verification?: {
    defaultTtl?: number;
    ttlByOperation?: Record<string, number>;
  };
  policies?: any[];
}

export class MfaService {
  public policyRegistry = new MfaPolicyRegistry();
  public driverRegistry = new MfaDriverRegistry();
  public policyEngine: MfaPolicyEngine;
  public challenges = new ChallengeManager();
  public verifications = new VerificationManager();
  public secretCipher: any = null;

  constructor(public config: MfaConfig = {}) {
    this.policyEngine = new MfaPolicyEngine(this.policyRegistry.list());
  }

  private encryptSecret(secret: string): string {
    if (this.secretCipher) {
      try {
        const bytes = this.secretCipher.encrypt(secret);
        return Buffer.from(bytes).toString("base64");
      } catch {
        // fall through to plain encoding
      }
    }
    return Buffer.from(secret).toString("base64");
  }

  private decryptSecret(stored: string): string {
    if (this.secretCipher) {
      try {
        const bytes = Buffer.from(stored, "base64");
        return this.secretCipher.decryptToString(new Uint8Array(bytes));
      } catch {
        // fall through to plain decoding
      }
    }
    return Buffer.from(stored, "base64").toString();
  }

  verificationTtl(operation?: string): number {
    if (operation && this.config?.verification?.ttlByOperation?.[operation]) {
      return this.config.verification.ttlByOperation[operation];
    }
    return this.config?.verification?.defaultTtl ?? 300;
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
    const encrypted = this.encryptSecret(secret);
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
    try {
      eventBus.publish("system:mfa:factor-enrolled", {
        userId,
        factorId: id,
        driverId: "totp",
      });
    } catch {
      // ignore event errors
    }
    return { factorId: id, secret, uri };
  }

  async verifyTotpEnrollment(factorId: string, code: string): Promise<boolean> {
    const rec = await MfaFactor.find(factorId);
    if (!rec) return false;
    const j = rec.toJSON() as any;
    const secret = this.decryptSecret(j.secretEncrypted ?? j.secret_encrypted);
    const lastCounter = j.lastUsedCounter ?? j.last_used_counter ?? undefined;
    const { verifyTotp } = await import("./crypto/totp.js");
    const res = verifyTotp(secret, code, { window: 1, lastCounter });
    if (!res.valid) return false;
    if (res.counter !== undefined) {
      try {
        await MfaFactor.where("id", factorId).update({
          lastUsedCounter: res.counter,
        });
      } catch {
        // ignore
      }
    }
    return true;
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
    try {
      eventBus.publish("system:mfa:recovery-codes-regenerated", { userId });
    } catch {
      // ignore
    }
    return codes;
  }

  async useRecoveryCode(userId: string, code: string): Promise<boolean> {
    const rows = await MfaRecoveryCode.where("user_id", userId).get();
    for (const r of rows) {
      const j = r.toJSON() as any;
      if (j.usedAt || j.used_at) continue;
      if (hashCode(code) === (j.codeHash ?? j.code_hash)) {
        const affected = await MfaRecoveryCode.where("id", j.id)
          .where("used_at", null)
          .update({ usedAt: new Date() });
        if (affected > 0) {
          try {
            eventBus.publish("system:mfa:recovery-code-used", { userId });
          } catch {
            // ignore
          }
          return true;
        }
        return false;
      }
    }
    return false;
  }

  async removeFactor(factorId: string): Promise<void> {
    await MfaFactor.destroy(factorId);
    try {
      eventBus.publish("system:mfa:factor-removed", { factorId });
    } catch {
      // ignore
    }
  }

  async renameFactor(factorId: string, name: string): Promise<void> {
    await MfaFactor.where("id", factorId).update({ name });
  }

  async beginPasskeyRegistration(
    userId: string,
    userName: string,
    excludeCredentialIDs: string[] = [],
  ): Promise<{ challengeId: string; options: any }> {
    const driver: any = this.driverRegistry.get("passkey");
    if (!driver) throw new Error("passkey driver not registered");
    const options = await driver.beginRegistration(
      userId,
      userName,
      excludeCredentialIDs,
    );
    const challenge = options?.challenge;
    const ch = await this.challenges.create({
      userId,
      sessionId: "registration",
      operation: "passkey:register",
      driverId: "passkey",
      factorId: null,
      ttlSeconds: 300,
      challenge,
    });
    return { challengeId: ch.id, options };
  }

  async finishPasskeyRegistration(
    challengeId: string,
    response: any,
    name?: string | null,
  ): Promise<string | null> {
    const ch = await this.challenges.get(challengeId);
    if (!ch) return null;
    const userId = ch.userId ?? ch.user_id;
    const sessionId = ch.sessionId ?? ch.session_id;
    const operation = ch.operation;
    const consumed = await this.challenges.consume(
      challengeId,
      userId,
      sessionId,
      operation,
    );
    if (!consumed) return null;
    const driver: any = this.driverRegistry.get("passkey");
    if (!driver) return null;
    let result: any;
    try {
      result = await driver.finishRegistration(response, consumed.challenge);
    } catch {
      return null;
    }
    if (!result?.verified) {
      return null;
    }
    const info = result.registrationInfo;
    const id = randomBytes(16).toString("hex");
    await MfaFactor.create({
      id,
      userId,
      driverId: "passkey",
      type: "passkey",
      name: name ?? "Passkey",
      secretEncrypted: null,
      credentialId: info?.credential?.id ?? info?.credentialID ?? null,
      publicKey:
        (info?.credential?.publicKey ?? info?.credentialPublicKey)
          ? Buffer.from(
              info?.credential?.publicKey ?? info?.credentialPublicKey,
            ).toString("base64")
          : null,
      counter: info?.credential?.counter ?? info?.counter ?? 0,
      transports: response?.response?.transports ?? null,
      aaguid: info?.aaguid ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    try {
      eventBus.publish("system:mfa:factor-enrolled", {
        userId,
        factorId: id,
        driverId: "passkey",
      });
    } catch {
      // ignore
    }
    return id;
  }

  async beginPasskeyAuthentication(
    userId: string,
    sessionId: string,
    operation: string = "passkey:authenticate",
  ): Promise<{ challengeId: string; options: any } | null> {
    const factors = await this.listFactors(userId);
    const passkeys = factors.filter((f) => f.driverId === "passkey");
    if (passkeys.length === 0) return null;
    const driver: any = this.driverRegistry.get("passkey");
    if (!driver) return null;
    const allowCredentials = passkeys.map((f) => ({
      id: f.credentialId,
      type: "public-key",
    }));
    const options = await driver.beginAuthentication(allowCredentials);
    const challenge = options?.challenge;
    const ch = await this.challenges.create({
      userId,
      sessionId,
      operation,
      driverId: "passkey",
      factorId: null,
      ttlSeconds: 300,
      challenge,
    });
    return { challengeId: ch.id, options };
  }

  async finishPasskeyAuthentication(
    challengeId: string,
    response: any,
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
    const credentialId = response?.id;
    const factors = await this.listFactors(userId);
    const factor = factors.find(
      (f) => f.driverId === "passkey" && f.credentialId === credentialId,
    );
    if (!factor) return false;
    const factorRec = await MfaFactor.find(factor.id);
    if (!factorRec) return false;
    const fj = factorRec.toJSON() as any;
    const driver: any = this.driverRegistry.get("passkey");
    if (!driver) return false;
    const publicKey = fj.publicKey ?? fj.public_key;
    const counter = fj.counter ?? 0;
    let credential: any;
    try {
      credential = {
        id: fj.credentialId ?? fj.credential_id,
        publicKey: Buffer.from(publicKey, "base64"),
        counter,
      };
    } catch {
      return false;
    }
    let result: any;
    try {
      result = await driver.finishAuthentication(
        response,
        consumed.challenge,
        credential,
      );
    } catch {
      return false;
    }
    if (!result?.verified) return false;
    // update counter
    try {
      const newCounter = result.authenticationInfo?.newCounter ?? counter;
      await MfaFactor.where("id", factor.id).update({
        counter: newCounter,
      });
    } catch {
      // ignore
    }
    // create verification if operation is a real operation (not authenticate)
    if (operation && operation !== "passkey:authenticate") {
      await this.verifications.create({
        userId,
        sessionId,
        operation,
        method: "passkey",
        driverId: "passkey",
        factorId: factor.id,
        ttlSeconds: this.verificationTtl(operation),
      });
    }
    try {
      eventBus.publish("system:mfa:verification-succeeded", {
        userId,
        method: "passkey",
        operation,
      });
    } catch {
      // ignore
    }
    return true;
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
    // refresh providers list
    this.policyEngine = new MfaPolicyEngine(this.policyRegistry.list());
    const policy = await this.policyEngine.resolve(context);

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
      const secret = this.decryptSecret(
        fj.secretEncrypted ?? fj.secret_encrypted,
      );
      const lastCounter =
        fj.lastUsedCounter ?? fj.last_used_counter ?? undefined;
      const { verifyTotp } = await import("./crypto/totp.js");
      const res = verifyTotp(secret, response, { window: 1, lastCounter });
      if (!res.valid) {
        try {
          eventBus.publish("system:mfa:verification-failed", {
            userId,
            method: driverId,
          });
        } catch {
          // ignore
        }
        return false;
      }
      if (res.counter !== undefined) {
        try {
          await MfaFactor.where("id", factorId).update({
            lastUsedCounter: res.counter,
          });
        } catch {
          // ignore
        }
      }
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
      ttlSeconds: this.verificationTtl(operation),
    });
    try {
      eventBus.publish("system:mfa:verification-succeeded", {
        userId,
        method: driverId,
        operation,
      });
    } catch {
      // ignore
    }
    return true;
  }
}
