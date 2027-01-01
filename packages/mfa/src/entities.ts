export type MfaDriverId = string;
export type MfaFactorType = "totp" | "passkey" | "recovery_code" | string;

export interface MfaFactorRecord {
  id: string;
  userId: string;
  driverId: MfaDriverId;
  type: MfaFactorType;
  name: string | null;
  secretEncrypted: string | null; // TOTP secret encrypted
  credentialId: string | null; // passkey
  publicKey: string | null;
  counter: number | null;
  transports: string[] | null;
  aaguid: string | null;
  createdAt: Date;
  updatedAt: Date | null;
}

export interface MfaChallengeRecord {
  id: string;
  userId: string;
  sessionId: string;
  operation: string;
  driverId: MfaDriverId;
  factorId: string | null;
  challenge: string;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface MfaVerificationRecord {
  id: string;
  userId: string;
  sessionId: string;
  operation: string;
  method: string;
  driverId: MfaDriverId;
  factorId: string;
  verifiedAt: Date;
  expiresAt: Date;
}

export interface MfaRecoveryCodeRecord {
  id: string;
  userId: string;
  codeHash: string;
  usedAt: Date | null;
  createdAt: Date;
}

export type MfaStatus =
  | "not_required"
  | "enrollment_grace"
  | "enrollment_required"
  | "verification_required"
  | "verified"
  | "expired";

export interface MfaPolicy {
  required: boolean;
  allowedMethods: string[];
  verificationTtl: number; // seconds
  reason?: string;
  gracePeriodEndsAt?: Date | null;
}

export interface MfaPolicyContext {
  userId: string;
  sessionId: string;
  operation: string;
  factors: MfaFactorRecord[];
  [key: string]: any;
}

export interface MfaPolicyProvider {
  readonly id: string;
  resolve(context: MfaPolicyContext): Promise<MfaPolicy | null>;
}

export interface MfaDriverCapabilities {
  [key: string]: boolean | string[] | undefined;
}

export interface MfaDriverContext {
  container: any;
  config: any;
  [key: string]: any;
}

export interface MfaDriver {
  readonly id: MfaDriverId;
  readonly type: string;
  readonly capabilities: MfaDriverCapabilities;
  initialize(context: MfaDriverContext): Promise<void>;
  dispose?(): Promise<void>;
}

export interface MfaRequireResult {
  status: MfaStatus;
  challengeId?: string;
  allowedMethods?: string[];
  verificationTtl?: number;
}

export class MfaError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = "MfaError";
  }
}

export class MfaChallengeRequiredError extends MfaError {
  constructor(
    public challengeId: string,
    public allowedMethods: string[],
  ) {
    super("MFA challenge required", "CHALLENGE_REQUIRED");
    this.name = "MfaChallengeRequiredError";
  }
}
