import { randomUUID } from "node:crypto";
import type {
  AuthIdentity,
  CreateIdentityRecord,
  IdentityLookup,
  IIdentityRepository,
} from "./contracts.js";
import { AuthIdentityModel } from "./identity.model.js";

function normalizeProvider(providerId: string | null | undefined): string {
  return providerId ?? "";
}

function mapRow(row: Record<string, any>): AuthIdentity {
  const providerRaw = row.providerId ?? row.provider_id;
  return {
    id: row.id,
    userId: row.userId ?? row.user_id,
    strategyId: row.strategyId ?? row.strategy_id,
    providerId:
      providerRaw === null || providerRaw === undefined || providerRaw === ""
        ? null
        : String(providerRaw),
    providerUserId: row.providerUserId ?? row.provider_user_id,
    secret: row.secret ?? null,
    metadata: row.metadata ?? {},
    createdAt: row.createdAt ?? row.created_at,
    updatedAt: row.updatedAt ?? row.updated_at ?? null,
  };
}

/** `IIdentityRepository` adapter backed by `AuthIdentityModel`. */
export class ActiveRecordIdentityRepository implements IIdentityRepository {
  async create(record: CreateIdentityRecord): Promise<AuthIdentity> {
    const created = await AuthIdentityModel.create({
      id: record.id ?? randomUUID(),
      userId: record.userId,
      strategyId: record.strategyId,
      providerId: normalizeProvider(record.providerId),
      providerUserId: record.providerUserId,
      secret: record.secret ?? null,
      metadata: record.metadata ?? {},
    });
    return mapRow(created.toJSON() as Record<string, any>);
  }

  async findById(id: string): Promise<AuthIdentity | null> {
    const row = await AuthIdentityModel.find(id);
    return row ? mapRow(row.toJSON() as Record<string, any>) : null;
  }

  async findUnique(lookup: IdentityLookup): Promise<AuthIdentity | null> {
    const row = await AuthIdentityModel.where("strategy_id", lookup.strategyId)
      .where("provider_id", normalizeProvider(lookup.providerId))
      .where("provider_user_id", lookup.providerUserId)
      .first();
    return row ? mapRow(row.toJSON() as Record<string, any>) : null;
  }

  async findByUserId(userId: string): Promise<AuthIdentity[]> {
    const rows = await AuthIdentityModel.where("user_id", userId).get();
    return rows.map((row) => mapRow(row.toJSON() as Record<string, any>));
  }

  async countByUserId(userId: string): Promise<number> {
    return await AuthIdentityModel.where("user_id", userId).count();
  }

  async updateSecret(id: string, secret: string): Promise<void> {
    await AuthIdentityModel.where("id", id).update({
      secret,
      updatedAt: new Date(),
    });
  }

  async updateMetadata(
    id: string,
    metadata: Record<string, any>,
  ): Promise<void> {
    await AuthIdentityModel.where("id", id).update({
      metadata,
      updatedAt: new Date(),
    });
  }

  async remove(id: string): Promise<void> {
    await AuthIdentityModel.where("id", id).delete();
  }
}
