"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/app/actions/auth";
import { AuthShell, FormAlert } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
        <label
          htmlFor="code"
          className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          <span>Reset code</span>
          <Input
            id="code"
            name="code"
            type="text"
            required
            placeholder="Check server console"
            className="font-mono tracking-wider"
          />
        </label>

        <label
          htmlFor="password"
          className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          <span>New password</span>
          <Input
            id="password"
            name="password"
            type="password"
            required
            placeholder="Minimum 8 characters"
          />
        </label>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Updating..." : "Reset password"}
        </Button>
      </form>
    </AuthShell>
  );
}
