import { generateSecret, provisioningUri, verifyTotp } from "../crypto/totp.js";
import type {
  MfaDriver,
  MfaDriverCapabilities,
  MfaDriverContext,
} from "../entities.js";

export interface TotpEnrollment {
  factorId: string;
  secret: string; // base32 (shown once)
  uri: string;
}

export class TotpDriver implements MfaDriver {
  readonly id = "totp";
  readonly type = "totp";
  readonly capabilities: MfaDriverCapabilities = {
    totp: true,
    enrollment: true,
    verification: true,
  };
  async initialize(_context: MfaDriverContext): Promise<void> {
    return;
  }

  generateSecret(): string {
    return generateSecret();
  }

  createEnrollment(
    account: string,
    issuer: string,
    period = 30,
    digits = 6,
  ): TotpEnrollment {
    const secret = generateSecret();
    const uri = provisioningUri(secret, account, issuer, { period, digits });
    return { factorId: "", secret, uri };
  }

  verify(
    code: string,
    secretBase32: string,
    lastCounter?: number,
    window = 1,
  ): { valid: boolean; counter?: number } {
    return verifyTotp(secretBase32, code, { window, lastCounter });
  }
}
