import { OAuthStateModel } from "./state.model.js";

export interface OAuthStateRecord {
  id: string;
  stateHash: string;
  providerId: string;
  strategyId: string;
  codeVerifier: Uint8Array;
  nonce: string | null;
  redirectUri: string;
  returnTo: string | null;
  linkUserId: string | null;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt?: Date;
}

export interface CreateOAuthStateRecord {
  id: string;
  stateHash: string;
  providerId: string;
  strategyId: string;
  codeVerifier: Uint8Array;
  nonce?: string | null;
  redirectUri: string;
  returnTo?: string | null;
  linkUserId?: string | null;
  expiresAt: Date;
}

export interface IOAuthStateRepository {
  create(record: CreateOAuthStateRecord): Promise<OAuthStateRecord>;
  findValidByHash(
    stateHash: string,
    now: Date,
  ): Promise<OAuthStateRecord | null>;
  /** Atomically marks the state as consumed. Returns false if already used. */
  consume(id: string, now: Date): Promise<boolean>;
}

export const OAUTH_STATE_REPOSITORY = Symbol.for(
  "vepr:auth:oauth-state-repository",
);

function mapRow(row: Record<string, any>): OAuthStateRecord {
  const verifier = row.codeVerifier ?? row.code_verifier;
  let decoded: Uint8Array;
  if (verifier instanceof Uint8Array) {
    decoded = verifier;
  } else if (typeof verifier === "string") {
    decoded = new Uint8Array(Buffer.from(verifier, "base64"));
  } else {
    decoded = new Uint8Array(verifier ?? []);
  }
  return {
    id: row.id,
    stateHash: row.stateHash ?? row.state_hash,
    providerId: row.providerId ?? row.provider_id,
    strategyId: row.strategyId ?? row.strategy_id ?? "oauth",
    codeVerifier: decoded,
    nonce: row.nonce ?? null,
    redirectUri: row.redirectUri ?? row.redirect_uri,
    returnTo: row.returnTo ?? row.return_to ?? null,
    linkUserId: row.linkUserId ?? row.link_user_id ?? null,
    expiresAt: row.expiresAt ?? row.expires_at,
    consumedAt: row.consumedAt ?? row.consumed_at ?? null,
    createdAt: row.createdAt ?? row.created_at,
  };
}

export class ActiveRecordOAuthStateRepository implements IOAuthStateRepository {
  async create(record: CreateOAuthStateRecord): Promise<OAuthStateRecord> {
    const created = await OAuthStateModel.create({
      id: record.id,
      stateHash: record.stateHash,
      providerId: record.providerId,
      strategyId: record.strategyId,
      codeVerifier: Buffer.from(record.codeVerifier).toString("base64"),
      nonce: record.nonce ?? null,
      redirectUri: record.redirectUri,
      returnTo: record.returnTo ?? null,
      linkUserId: record.linkUserId ?? null,
      expiresAt: record.expiresAt,
    });
    return mapRow(created.toJSON() as Record<string, any>);
  }

  async findValidByHash(
    stateHash: string,
    now: Date,
  ): Promise<OAuthStateRecord | null> {
    const row = await OAuthStateModel.where("state_hash", stateHash)
      .whereNull("consumed_at")
      .where("expires_at", ">", now)
      .first();
    return row ? mapRow(row.toJSON() as Record<string, any>) : null;
  }

  async consume(id: string, now: Date): Promise<boolean> {
    const updated = await OAuthStateModel.where("id", id)
      .whereNull("consumed_at")
      .toKnex()
      .update({ consumed_at: now });
    return Number(updated) > 0;
  }
}
