import { type CastType, Model } from "@vepr/orm";
import { User } from "../users/user.model.js";

export interface AuthIdentityAttributes {
  id: string;
  userId?: string;
  user_id?: string;
  strategyId?: string;
  strategy_id?: string;
  providerId?: string | null;
  provider_id?: string | null;
  providerUserId?: string;
  provider_user_id?: string;
  secret?: string | null;
  metadata?: Record<string, any> | null;
  createdAt?: Date;
  created_at?: Date;
  updatedAt?: Date | null;
  updated_at?: Date | null;
}

export class AuthIdentityModel extends Model<AuthIdentityAttributes> {
  static override table = "auth_identities";

  static override casts: Record<string, CastType> = {
    metadata: "json",
    createdAt: "datetime",
    created_at: "datetime",
    updatedAt: "datetime",
    updated_at: "datetime",
  };

  user() {
    const fk =
      this.getAttribute("user_id") !== undefined ? "user_id" : "userId";
    return this.belongsTo(User, fk);
  }
}
