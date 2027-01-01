import { type CastType, Model } from "@vepr/orm";

export interface MfaRecoveryCodeAttributes {
  id: string;
  userId: string;
  codeHash: string;
  usedAt?: Date | null;
  createdAt?: Date;
}

export class MfaRecoveryCode extends Model<MfaRecoveryCodeAttributes> {
  static override table = "mfa_recovery_codes";
  static override casts: Record<string, CastType> = {
    usedAt: "datetime",
    createdAt: "datetime",
  };
}
