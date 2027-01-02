"use server";

import { getCurrentSession } from "@vepr/auth";
import { app } from "@vepr/core";
import { MFA_SERVICE } from "@vepr/mfa";
import QRCode from "qrcode";
import { bootstrap } from "@/lib/vepr";

export interface MfaActionState {
  error?: string;
  success?: string;
  secret?: string;
  uri?: string;
  factorId?: string;
  qrCode?: string;
}

export async function enrollTotpAction(): Promise<MfaActionState> {
  try {
    await bootstrap();
    const { user } = await getCurrentSession();
    if (!user) return { error: "You must be signed in." };
    const mfa = await app(MFA_SERVICE);
    const result = await mfa.enrollTotp(user.id, user.email, "Vepr");
    const qrCode = await QRCode.toDataURL(result.uri);
    return {
      success:
        "TOTP factor created. Scan the QR code with your authenticator app.",
      secret: result.secret,
      uri: result.uri,
      factorId: result.factorId,
      qrCode,
    };
  } catch (err: any) {
    return { error: err?.message || "Enrollment failed." };
  }
}

export async function verifyEnrollmentAction(
  _prevState: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  try {
    await bootstrap();
    const factorId = String(formData.get("factorId") ?? "");
    const code = String(formData.get("code") ?? "").trim();
    const mfa = await app(MFA_SERVICE);
    const ok = await mfa.verifyTotpEnrollment(factorId, code);
    if (!ok) return { error: "Invalid code." };
    return { success: "TOTP enrollment verified." };
  } catch (err: any) {
    return { error: err?.message || "Verification failed." };
  }
}

export async function getEnabledMfaDriversAction(): Promise<{
  drivers?: string[];
  error?: string;
}> {
  try {
    await bootstrap();
    const mfa = await app(MFA_SERVICE);
    return { drivers: mfa.driverRegistry.list().map((d: any) => d.id) };
  } catch (err: any) {
    return { error: err?.message || "Failed to load MFA drivers." };
  }
}

export async function generateRecoveryCodesAction(): Promise<MfaActionState> {
  try {
    await bootstrap();
    const { user } = await getCurrentSession();
    if (!user) return { error: "You must be signed in." };
    const mfa = await app(MFA_SERVICE);
    const codes = await mfa.generateRecoveryCodes(user.id);
    return { success: codes.join(", ") };
  } catch (err: any) {
    return { error: err?.message || "Failed to generate recovery codes." };
  }
}

export async function beginPasskeyRegistrationAction(): Promise<{
  error?: string;
  challengeId?: string;
  options?: any;
}> {
  try {
    await bootstrap();
    const { user } = await getCurrentSession();
    if (!user) return { error: "You must be signed in." };
    const mfa = await app(MFA_SERVICE);
    const factors = await mfa.listFactors(user.id);
    const exclude = factors
      .filter((f: any) => f.driverId === "passkey")
      .map((f: any) => f.credentialId)
      .filter(Boolean);
    const res = await mfa.beginPasskeyRegistration(
      user.id,
      user.email,
      exclude,
    );
    return { challengeId: res.challengeId, options: res.options };
  } catch (err: any) {
    return { error: err?.message || "Failed to begin passkey registration." };
  }
}

export async function finishPasskeyRegistrationAction(
  challengeId: string,
  response: any,
  name?: string,
): Promise<MfaActionState> {
  try {
    await bootstrap();
    const mfa = await app(MFA_SERVICE);
    const id = await mfa.finishPasskeyRegistration(challengeId, response, name);
    if (!id) return { error: "Passkey registration failed." };
    return { success: "Passkey registered." };
  } catch (err: any) {
    return { error: err?.message || "Passkey registration failed." };
  }
}

export async function beginPasskeyAuthenticationAction(
  operation: string = "delete_article",
): Promise<{
  error?: string;
  challengeId?: string;
  options?: any;
}> {
  try {
    await bootstrap();
    const { user, session } = await getCurrentSession();
    if (!user) return { error: "You must be signed in." };
    const mfa = await app(MFA_SERVICE);
    const res = await mfa.beginPasskeyAuthentication(
      user.id,
      session?.id ?? "",
      operation,
    );
    if (!res) return { error: "No passkeys registered." };
    return { challengeId: res.challengeId, options: res.options };
  } catch (err: any) {
    return { error: err?.message || "Failed to begin passkey authentication." };
  }
}

export async function finishPasskeyAuthenticationAction(
  challengeId: string,
  response: any,
): Promise<MfaActionState> {
  try {
    await bootstrap();
    const mfa = await app(MFA_SERVICE);
    const ok = await mfa.finishPasskeyAuthentication(challengeId, response);
    if (!ok) return { error: "Passkey verification failed." };
    return { success: "Passkey verified." };
  } catch (err: any) {
    return { error: err?.message || "Passkey verification failed." };
  }
}
