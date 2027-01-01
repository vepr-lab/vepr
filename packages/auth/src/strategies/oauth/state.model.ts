import { type CastType, Model } from "@vepr/orm";

export interface OAuthStateAttributes {
  id: string;
  stateHash: string;
  state_hash?: string;
  providerId: string;
  provider_id?: string;
  strategyId?: string;
  strategy_id?: string;
  codeVerifier: string;
  code_verifier?: string;
  nonce?: string | null;
  redirectUri: string;
  redirect_uri?: string;
  returnTo?: string | null;
  return_to?: string | null;
  linkUserId?: string | null;
  link_user_id?: string | null;
  expiresAt: Date;
  expires_at?: Date;
  consumedAt?: Date | null;
  consumed_at?: Date | null;
  createdAt?: Date;
  created_at?: Date;
}

export class OAuthStateModel extends Model<OAuthStateAttributes> {
  static override table = "auth_oauth_states";
  static override timestamps = false;

  static override casts: Record<string, CastType> = {
    expiresAt: "datetime",
    expires_at: "datetime",
    consumedAt: "datetime",
    consumed_at: "datetime",
    createdAt: "datetime",
    created_at: "datetime",
  };
}
