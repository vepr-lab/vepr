import { type CastType, Model } from "@vepr/orm";

export interface MfaChallengeAttributes {
  id: string;
  userId: string;
  sessionId: string;
  operation: string;
  driverId: string;
  factorId?: string | null;
  challenge: string;
  expiresAt: Date;
  consumedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date | null;
}

export class MfaChallenge extends Model<MfaChallengeAttributes> {
  static override table = "mfa_challenges";
  static override casts: Record<string, CastType> = {
    expiresAt: "datetime",
    consumedAt: "datetime",
    createdAt: "datetime",
    updatedAt: "datetime",
  };
}
