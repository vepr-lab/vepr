import { randomBytes } from "node:crypto";
import { MfaVerification } from "../models/mfa-verification.model.js";

export interface CreateVerificationInput {
  userId: string;
  sessionId: string;
  operation: string;
  method: string;
  driverId: string;
  factorId: string;
  ttlSeconds: number;
}

export class VerificationManager {
  async create(input: CreateVerificationInput) {
    const id = randomBytes(16).toString("hex");
    const now = new Date();
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const record = await MfaVerification.create({
      id,
      userId: input.userId,
      sessionId: input.sessionId,
      operation: input.operation,
      method: input.method,
      driverId: input.driverId,
      factorId: input.factorId,
      verifiedAt: now,
      expiresAt,
    });
    return record.toJSON() as any;
  }

  async findValid(
    userId: string,
    sessionId: string,
    operation: string,
  ): Promise<any | null> {
    const rows = await MfaVerification.where("user_id", userId).get();
    for (const r of rows) {
      const j = r.toJSON() as any;
      if ((j.sessionId ?? j.session_id) !== sessionId) continue;
      if (j.operation !== operation) continue;
      const expiresAt = new Date(j.expiresAt ?? j.expires_at);
      if (expiresAt.getTime() < Date.now()) continue;
      return j;
    }
    return null;
  }

  async invalidateBySession(sessionId: string): Promise<void> {
    await MfaVerification.where("session_id", sessionId).delete();
  }
}
