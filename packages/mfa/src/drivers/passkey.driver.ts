import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type {
  MfaDriver,
  MfaDriverCapabilities,
  MfaDriverContext,
} from "../entities.js";

export class PasskeyDriver implements MfaDriver {
  readonly id = "passkey";
  readonly type = "passkey";
  readonly capabilities: MfaDriverCapabilities = {
    passkey: true,
    enrollment: true,
    verification: true,
  };
  private rpId = "localhost";
  private rpName = "Vepr";
  private origins: string[] = ["http://localhost"];

  async initialize(context: MfaDriverContext): Promise<void> {
    this.rpId = context.config?.rpId ?? this.rpId;
    this.rpName = context.config?.rpName ?? this.rpName;
    this.origins = context.config?.origins ?? this.origins;
  }

  async beginRegistration(
    userId: string,
    userName: string,
    excludeCredentialIDs: string[] = [],
  ): Promise<any> {
    return generateRegistrationOptions({
      rpName: this.rpName,
      rpID: this.rpId,
      userID: Buffer.from(userId),
      userName,
      attestationType: "none",
      excludeCredentials: excludeCredentialIDs.map((id) => ({
        id,
        type: "public-key",
      })),
      authenticatorSelection: {
        userVerification: "preferred",
        residentKey: "preferred",
      },
    });
  }

  async finishRegistration(response: any, expectedChallenge: string) {
    return verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: this.origins,
      expectedRPID: this.rpId,
    });
  }

  async beginAuthentication(
    allowCredentials: { id: string; type: "public-key" }[] = [],
  ): Promise<any> {
    return generateAuthenticationOptions({
      rpID: this.rpId,
      allowCredentials,
      userVerification: "preferred",
    });
  }

  async finishAuthentication(
    response: any,
    expectedChallenge: string,
    credential: { id: string; publicKey: Uint8Array; counter: number },
  ) {
    return verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: this.origins,
      expectedRPID: this.rpId,
      authenticator: {
        credentialID: credential.id,
        credentialPublicKey: credential.publicKey,
        counter: credential.counter,
      } as any,
    });
  }
}
