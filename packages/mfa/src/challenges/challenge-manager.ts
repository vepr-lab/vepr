import { randomBytes } from "node:crypto";
import { eventBus } from "@vepr/core";
import { MfaChallenge } from "../models/mfa-challenge.model.js";

export interface ChallengeInput {
  userId: string;
  sessionId: string;
  operation: string;
  driverId: string;
  factorId?: string | null;
  ttlSeconds?: number;
  challenge?: string;
}

export class ChallengeManager {
  async create(input: ChallengeInput) {
    const id = randomBytes(16).toString("hex");
    const challenge = input.challenge ?? randomBytes(32).toString("base64url");
    const ttl = input.ttlSeconds ?? 300;
    const expiresAt = new Date(Date.now() + ttl * 1000);
    const record = await MfaChallenge.create({
      id,
      userId: input.userId,
      sessionId: input.sessionId,
      operation: input.operation,
      driverId: input.driverId,
      factorId: input.factorId ?? null,
      challenge,
      expiresAt,
      consumedAt: null,
      createdAt: new Date(),
    });
    try {
      eventBus.publish("system:mfa:challenge-created", {
        challengeId: id,
        userId: input.userId,
        operation: input.operation,
      });
    } catch {
      // ignore
    }
    return record.toJSON() as any;
  }

  async consume(
    challengeId: string,
    userId: string,
    sessionId: string,
    operation: string,
  ) {
    const rec = await MfaChallenge.find(challengeId);
    if (!rec) return null;
    const json = rec.toJSON() as any;
    if (json.userId !== userId && json.user_id !== userId) return null;
    if (json.sessionId !== sessionId && json.session_id !== sessionId)
      return null;
    if (json.operation !== operation) return null;
    const expiresAt = new Date(json.expiresAt ?? json.expires_at);
    if (expiresAt.getTime() < Date.now()) return null;
    if (json.consumedAt || json.consumed_at) return null;
    const affected = await MfaChallenge.where("id", challengeId)
      .where("consumed_at", null)
      .update({ consumedAt: new Date() });
    if (affected === 0) return null;
    try {
      eventBus.publish("system:mfa:challenge-consumed", {
        challengeId,
        userId,
        operation,
      });
    } catch {
      // ignore
    }
    return json;
  }

  async get(challengeId: string) {
    const rec = await MfaChallenge.find(challengeId);
    return rec ? (rec.toJSON() as any) : null;
  }
}
