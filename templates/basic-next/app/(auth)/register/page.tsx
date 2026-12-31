"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/actions/auth";
import {
  AuthShell,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "@/components/AuthShell";

export default function RegisterPage() {
  const [state, formAction, pending] = useActionState(registerAction, {});

  return (
    <AuthShell
      title="Create account"
      description="Register a new user to get started."
      footer={
        <Link
          href="/login"
          className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
        >
          Already have an account? Sign in
        </Link>
      }
    >
      {state.error ? <FormAlert variant="error" message={state.error} /> : null}

      <form action={formAction} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <span>Username</span>
          <input
            name="username"
            type="text"
            required
            placeholder="johndoe"
            className={INPUT_CLASS}
          />
        </label>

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

        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <span>Password</span>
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
          {pending ? "Creating..." : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
