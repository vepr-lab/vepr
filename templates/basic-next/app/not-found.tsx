import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50/60 px-4 dark:bg-zinc-950">
      <div className="max-w-md space-y-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Page not found
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          The page you are looking for does not exist.
        </p>
        <Link href="/" className={cn(buttonVariants(), "inline-flex")}>
          Go home
        </Link>
      </div>
    </main>
  );
}
