"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/actions/auth";
import { AuthShell, FormAlert } from "@/components/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
        <label
          htmlFor="username"
          className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          <span>Username</span>
          <Input
            id="username"
            name="username"
            type="text"
            required
            placeholder="johndoe"
          />
        </label>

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
            placeholder="Minimum 8 characters"
          />
        </label>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Creating..." : "Create account"}
        </Button>
      </form>
    </AuthShell>
  );
}
