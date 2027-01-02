import { type CastType, Model } from "@vepr/orm";

export interface MfaVerificationAttributes {
  id: string;
  userId: string;
  sessionId: string;
  operation: string;
  method: string;
  driverId: string;
  factorId: string;
  verifiedAt: Date;
  expiresAt: Date;
  createdAt?: Date;
  updatedAt?: Date | null;
}

export class MfaVerification extends Model<MfaVerificationAttributes> {
  static override table = "mfa_verifications";
  static override casts: Record<string, CastType> = {
    verifiedAt: "datetime",
    expiresAt: "datetime",
    createdAt: "datetime",
    updatedAt: "datetime",
  };
}
