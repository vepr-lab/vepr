"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  resendVerificationAction,
  verifyEmailAction,
} from "@/app/actions/auth";
import { AuthShell, FormAlert } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
        <label
          htmlFor="code"
          className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          <span>Verification code</span>
          <Input
            id="code"
            name="code"
            type="text"
            required
            placeholder="Check server console"
            className="font-mono uppercase tracking-widest"
          />
        </label>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Verifying..." : "Verify email"}
        </Button>
      </form>

      <form action={resendAction}>
        <Button
          type="submit"
          variant="outline"
          disabled={resending}
          className="w-full"
        >
          {resending ? "Sending..." : "Resend verification code"}
        </Button>
      </form>
    </AuthShell>
  );
}
