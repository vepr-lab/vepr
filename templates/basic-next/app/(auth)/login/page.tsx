"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import {
  AuthShell,
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "@/components/AuthShell";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, {});

  return (
    <AuthShell
      title="Sign in"
      description="Enter your credentials to access your account."
      footer={
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/register"
            className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
          >
            Create account
          </Link>
          <Link
            href="/forgot-password"
            className="underline-offset-4 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
          >
            Forgot password?
          </Link>
        </div>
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

        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          <span>Password</span>
          <input
            name="password"
            type="password"
            required
            placeholder="••••••••"
            className={INPUT_CLASS}
          />
        </label>

        <button
          type="submit"
          disabled={pending}
          className={PRIMARY_BUTTON_CLASS}
        >
          {pending ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}
