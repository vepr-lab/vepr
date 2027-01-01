/**
 * An authentication identity bound to an application user.
 * Strategy-specific data (for example a password hash) lives on the identity,
 * not on the global user record.
 */
export interface AuthIdentity {
  id: string;
  userId: string;
  strategyId: string;
  providerId: string | null;
  providerUserId: string;
  /** Strategy secret, for example the password hash for credentials. */
  secret?: string | null;
  metadata: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date | null;
  [key: string]: any;
}

export interface CreateIdentityRecord {
  id?: string;
  userId: string;
  strategyId: string;
  providerId?: string | null;
  providerUserId: string;
  secret?: string | null;
  metadata?: Record<string, any>;
}

export interface IdentityLookup {
  strategyId: string;
  providerId?: string | null;
  providerUserId: string;
}

export interface IIdentityRepository {
  create(record: CreateIdentityRecord): Promise<AuthIdentity>;
  findById(id: string): Promise<AuthIdentity | null>;
  findUnique(lookup: IdentityLookup): Promise<AuthIdentity | null>;
  findByUserId(userId: string): Promise<AuthIdentity[]>;
  countByUserId(userId: string): Promise<number>;
  updateSecret(id: string, secret: string): Promise<void>;
  updateMetadata(id: string, metadata: Record<string, any>): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Injection token for the identity repository port. */
export const IDENTITY_REPOSITORY = Symbol.for("vepr:auth:identity-repository");

/** Injection token for the identity manager service. */
export const IDENTITY_MANAGER = Symbol.for("vepr:auth:identity-manager");
