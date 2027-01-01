import { AppError, eventBus, Inject, Injectable } from "@vepr/core";
import {
  type AuthIdentity,
  type CreateIdentityRecord,
  IDENTITY_REPOSITORY,
  type IdentityLookup,
  type IIdentityRepository,
} from "./contracts.js";

@Injectable()
export class IdentityManager {
  constructor(
    @Inject(IDENTITY_REPOSITORY)
    private readonly identities: IIdentityRepository,
  ) {}

  public async createIdentity(
    record: CreateIdentityRecord,
  ): Promise<AuthIdentity> {
    const lookup: IdentityLookup = {
      strategyId: record.strategyId,
      providerId: record.providerId ?? null,
      providerUserId: record.providerUserId,
    };
    const existing = await this.identities.findUnique(lookup);
    if (existing) {
      throw AppError.Conflict(
        `Identity already exists for strategy "${record.strategyId}"`,
      );
    }
    const created = await this.identities.create(record);
    if (created.strategyId !== "credentials") {
      await eventBus.publish("system:auth:identity-linked", {
        userId: created.userId,
        strategyId: created.strategyId,
        providerId: created.providerId ?? null,
        identityId: created.id,
      });
    }
    return created;
  }

  public async getIdentity(identityId: string): Promise<AuthIdentity | null> {
    return await this.identities.findById(identityId);
  }

  public async findIdentity(
    strategyId: string,
    providerUserId: string,
    providerId?: string | null,
  ): Promise<AuthIdentity | null> {
    return await this.identities.findUnique({
      strategyId,
      providerId: providerId ?? null,
      providerUserId,
    });
  }

  public async findUserByIdentity(
    lookup: IdentityLookup,
  ): Promise<string | null> {
    const identity = await this.identities.findUnique(lookup);
    return identity ? identity.userId : null;
  }

  public async listIdentities(userId: string): Promise<AuthIdentity[]> {
    return await this.identities.findByUserId(userId);
  }

  /**
   * Explicitly links an identity to a user. Never links by email.
   */
  public async linkIdentity(
    userId: string,
    record: Omit<CreateIdentityRecord, "userId">,
  ): Promise<AuthIdentity> {
    const existing = await this.identities.findUnique({
      strategyId: record.strategyId,
      providerId: record.providerId ?? null,
      providerUserId: record.providerUserId,
    });
    if (existing) {
      if (existing.userId === userId) {
        return existing;
      }
      throw AppError.Conflict(
        "This identity is already linked to another account",
      );
    }
    const created = await this.identities.create({ ...record, userId });
    if (created.strategyId !== "credentials") {
      await eventBus.publish("system:auth:identity-linked", {
        userId,
        strategyId: created.strategyId,
        providerId: created.providerId ?? null,
        identityId: created.id,
      });
    }
    return created;
  }

  public async unlinkIdentity(
    userId: string,
    identityId: string,
    options?: { allowLast?: boolean },
  ): Promise<void> {
    const identity = await this.identities.findById(identityId);
    if (!identity || identity.userId !== userId) {
      throw AppError.NotFound("Identity not found");
    }
    if (!options?.allowLast) {
      const count = await this.identities.countByUserId(userId);
      if (count <= 1) {
        throw AppError.BadRequest(
          "Cannot unlink the last authentication identity",
        );
      }
    }
    await this.identities.remove(identityId);
    if (identity.strategyId !== "credentials") {
      await eventBus.publish("system:auth:identity-unlinked", {
        userId,
        strategyId: identity.strategyId,
        providerId: identity.providerId ?? null,
        identityId: identity.id,
      });
    }
  }

  public async updateSecret(identityId: string, secret: string): Promise<void> {
    await this.identities.updateSecret(identityId, secret);
  }

  public async updateMetadata(
    identityId: string,
    metadata: Record<string, any>,
  ): Promise<void> {
    await this.identities.updateMetadata(identityId, metadata);
  }
}
