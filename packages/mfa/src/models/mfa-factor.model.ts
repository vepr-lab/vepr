import { type CastType, Model } from "@vepr/orm";

export interface MfaFactorAttributes {
  id: string;
  userId: string;
  driverId: string;
  type: string;
  name?: string | null;
  secretEncrypted?: string | null;
  credentialId?: string | null;
  publicKey?: string | null;
  counter?: number | null;
  transports?: string[] | null;
  aaguid?: string | null;
  lastUsedCounter?: number | null;
  createdAt?: Date;
  updatedAt?: Date | null;
}

export class MfaFactor extends Model<MfaFactorAttributes> {
  static override table = "mfa_factors";
  static override casts: Record<string, CastType> = {
    transports: "json",
    createdAt: "datetime",
    updatedAt: "datetime",
  };
}
