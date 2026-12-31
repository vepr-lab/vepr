"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordResetAction } from "@/app/actions/auth";
import {
  AuthShell,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "@/components/AuthShell";

export default function ForgotPasswordPage() {
  const [state, formAction, pending] = useActionState(
    requestPasswordResetAction,
    {},
  );

  return (
    <AuthShell
      title="Forgot password"
      description="Enter your email address and we will log a reset code to the server console."
      footer={
        <Link
          href="/login"
          className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
        >
          Back to sign in
        </Link>
      }
    >
      {state.error ? <FormAlert variant="error" message={state.error} /> : null}

      <form action={formAction} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <span>Email</span>
          <input
            name="email"
            type="email"
            required
            placeholder="you@example.com"
            className={INPUT_CLASS}
          />
        </label>

        <button
          type="submit"
          disabled={pending}
          className={PRIMARY_BUTTON_CLASS}
        >
          {pending ? "Sending..." : "Send reset code"}
        </button>
      </form>
    </AuthShell>
  );
}
