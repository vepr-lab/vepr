"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  resendVerificationAction,
  verifyEmailAction,
} from "@/app/actions/auth";
import {
  AuthShell,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/AuthShell";

export default function VerifyEmailPage() {
  const [state, formAction, pending] = useActionState(verifyEmailAction, {});
  const [resendState, resendAction, resending] = useActionState(
    resendVerificationAction,
    {},
  );

  return (
    <AuthShell
      title="Verify your email"
      description="Enter the verification code logged in the server console."
      footer={
        <Link
          href="/panel"
          className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
        >
          Go to user panel &rarr;
        </Link>
      }
    >
      {state.error ? <FormAlert variant="error" message={state.error} /> : null}
      {resendState.error ? (
        <FormAlert variant="error" message={resendState.error} />
      ) : null}
      {resendState.success ? (
        <FormAlert variant="success" message={resendState.success} />
      ) : null}

      <form action={formAction} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <span>Verification code</span>
          <input
            name="code"
            type="text"
            required
            placeholder="Check server console"
            className={`${INPUT_CLASS} font-mono uppercase tracking-widest`}
          />
        </label>

        <button
          type="submit"
          disabled={pending}
          className={PRIMARY_BUTTON_CLASS}
        >
          {pending ? "Verifying..." : "Verify email"}
        </button>
      </form>

      <form action={resendAction}>
        <button
          type="submit"
          disabled={resending}
          className={`${SECONDARY_BUTTON_CLASS} w-full`}
        >
          {resending ? "Sending..." : "Resend verification code"}
        </button>
      </form>
    </AuthShell>
  );
}
