"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/app/actions/auth";
import {
  AuthShell,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "@/components/AuthShell";

export default function ResetPasswordPage() {
  const [state, formAction, pending] = useActionState(resetPasswordAction, {});

  return (
    <AuthShell
      title="Reset password"
      description="Enter the code from the server console and choose a new password."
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
          <span>Reset code</span>
          <input
            name="code"
            type="text"
            required
            placeholder="Check server console"
            className={`${INPUT_CLASS} font-mono tracking-wider`}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <span>New password</span>
          <input
            name="password"
            type="password"
            required
            placeholder="Minimum 8 characters"
            className={INPUT_CLASS}
          />
        </label>

        <button
          type="submit"
          disabled={pending}
          className={PRIMARY_BUTTON_CLASS}
        >
          {pending ? "Updating..." : "Reset password"}
        </button>
      </form>
    </AuthShell>
  );
}
