"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { AuthShell, FormAlert } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
            autoComplete="email"
          />
        </label>

        <label
          htmlFor="password"
          className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          <span>Password</span>
          <Input
            id="password"
            name="password"
            type="password"
            required
            placeholder="••••••••"
            autoComplete="current-password"
          />
        </label>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthShell>
  );
}
