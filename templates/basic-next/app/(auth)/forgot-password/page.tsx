"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordResetAction } from "@/app/actions/auth";
import { AuthShell, FormAlert } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
        <label
          htmlFor="email"
          className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          <span>Email</span>
          <Input
            id="email"
            name="email"
            type="email"
            required
            placeholder="you@example.com"
          />
        </label>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Sending..." : "Send reset code"}
        </Button>
      </form>
    </AuthShell>
  );
}
