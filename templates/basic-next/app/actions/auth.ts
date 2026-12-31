"use server";

import {
  AuthService,
  createEmailVerificationRequest,
  createPasswordResetSession,
  deleteEmailVerificationRequestCookie,
  deletePasswordResetSessionTokenCookie,
  deleteUserEmailVerificationRequest,
  generateSessionToken,
  getCurrentPasswordResetSession,
  getCurrentSession,
  getUserEmailVerificationRequestFromRequest,
  getUserFromEmail,
  invalidateUserPasswordResetSessions,
  sendPasswordResetEmail,
  sendVerificationEmail,
  sessionSignOut,
  setEmailVerificationRequestCookie,
  setPasswordResetSessionTokenCookie,
  setUserAsEmailVerifiedIfEmailMatches,
  updateUserPassword,
  verifyResetCode,
} from "@vepr/auth";
import { app, JOB_QUEUE, validateInput } from "@vepr/core";
import { redirect } from "next/navigation";
import { scheduleVerificationEmail } from "@/lib/jobs/send-verification-email";
import {
  firstValidationError,
  loginInputValidator,
  registerInputValidator,
  resetPasswordInputValidator,
} from "@/lib/validation/schemas";
import { bootstrap } from "@/lib/vepr";

export interface AuthActionState {
  error?: string;
  success?: string;
}

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  try {
    await bootstrap();
    const validated = await validateInput(loginInputValidator, {
      email: formData.get("email"),
      password: formData.get("password"),
    });

    if (!validated.success) {
      return { error: firstValidationError(validated.error) };
    }

    const authService = await app(AuthService);
    const res = await authService.signIn(validated.data);

    if (res.status !== "SUCCESS") {
      return {
        error:
          res.status === "ERROR"
            ? res.message
            : "Additional verification required.",
      };
    }

    const req = await createEmailVerificationRequest(
      res.user.id,
      res.user.email,
    );
    await setEmailVerificationRequestCookie(req);
    const queue = await app(JOB_QUEUE);
    await scheduleVerificationEmail(queue, res.user.email, req.code);
  } catch (err: any) {
    return { error: err?.message || "Sign in failed." };
  }

  redirect("/panel");
}

export async function registerAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  try {
    await bootstrap();
    const validated = await validateInput(registerInputValidator, {
      username: formData.get("username"),
      email: formData.get("email"),
      password: formData.get("password"),
    });

    if (!validated.success) {
      return { error: firstValidationError(validated.error) };
    }

    const authService = await app(AuthService);
    const res = await authService.signUp({
      ...validated.data,
      terms: true,
    });

    if (res.status !== "SUCCESS") {
      return {
        error:
          res.status === "ERROR"
            ? res.message
            : "Additional verification required.",
      };
    }

    const req = await createEmailVerificationRequest(
      res.user.id,
      res.user.email,
    );
    await setEmailVerificationRequestCookie(req);
    const queue = await app(JOB_QUEUE);
    await scheduleVerificationEmail(queue, res.user.email, req.code);
  } catch (err: any) {
    return { error: err?.message || "Registration failed." };
  }

  redirect("/verify-email");
}

export async function logoutAction(): Promise<void> {
  await bootstrap();
  await sessionSignOut();
  redirect("/login");
}

export async function requestPasswordResetAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  await bootstrap();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!email) {
    return { error: "Email is required." };
  }

  const user = await getUserFromEmail(email);
  if (user) {
    await invalidateUserPasswordResetSessions(user.id);
    const token = await generateSessionToken();
    const resetSession = await createPasswordResetSession(
      token,
      user.id,
      user.email,
    );
    await sendPasswordResetEmail(user.email, resetSession.code);
    await setPasswordResetSessionTokenCookie(token, resetSession.expiresAt);
  }

  redirect("/reset-password");
}

export async function resetPasswordAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  await bootstrap();
  const validated = await validateInput(resetPasswordInputValidator, {
    code: formData.get("code"),
    password: formData.get("password"),
  });

  if (!validated.success) {
    return { error: firstValidationError(validated.error) };
  }

  const { code, password } = validated.data;

  const { session, user } = await getCurrentPasswordResetSession();
  if (!session || !user) {
    return { error: "Password reset session expired or invalid." };
  }

  const check = await verifyResetCode(session.id, code);
  if (!check.valid) {
    return { error: check.error ?? "Invalid reset code." };
  }

  await updateUserPassword(user.id, password);
  await invalidateUserPasswordResetSessions(user.id);
  await deletePasswordResetSessionTokenCookie();

  redirect("/login");
}

export async function verifyEmailAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  await bootstrap();
  const code = String(formData.get("code") ?? "").trim();
  const { user } = await getCurrentSession();

  if (!user) {
    return { error: "You must be signed in to verify your email." };
  }

  const verificationRequest =
    await getUserEmailVerificationRequestFromRequest();
  if (!verificationRequest || verificationRequest.code !== code) {
    return { error: "Invalid or expired verification code." };
  }

  await setUserAsEmailVerifiedIfEmailMatches(
    user.id,
    verificationRequest.email,
  );
  await deleteUserEmailVerificationRequest(user.id);
  await deleteEmailVerificationRequestCookie();

  redirect("/panel");
}

export async function resendVerificationAction(): Promise<AuthActionState> {
  await bootstrap();
  const { user } = await getCurrentSession();

  if (!user) {
    return { error: "You must be signed in." };
  }

  const req = await createEmailVerificationRequest(user.id, user.email);
  await sendVerificationEmail(user.email, req.code);
  await setEmailVerificationRequestCookie(req);

  return { success: "Verification code sent (check server console)." };
}
