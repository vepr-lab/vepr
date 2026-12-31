import Link from "next/link";
import type { ReactNode } from "react";

export const INPUT_CLASS =
  "w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 shadow-2xs transition focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-300/15";

export const PRIMARY_BUTTON_CLASS =
  "inline-flex items-center justify-center rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200";

export const SECONDARY_BUTTON_CLASS =
  "inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800";

export function estimateReadTime(content: string): string {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min read`;
}

export function FormAlert({
  variant,
  message,
}: {
  variant: "error" | "success";
  message: string;
}) {
  const styles =
    variant === "error"
      ? "border-red-200 bg-red-50/90 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
      : "border-emerald-200 bg-emerald-50/90 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300";

  return (
    <p className={`rounded-xl border px-3.5 py-2.5 text-sm ${styles}`}>
      {message}
    </p>
  );
}

export function VeprMark({ label = "Vepr Blog" }: { label?: string }) {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-900 transition hover:opacity-80 dark:text-zinc-100"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 144 144"
        fill="none"
        className="size-6 shrink-0"
        aria-hidden="true"
      >
        <path
          d="M 26.980 63.667 C 20.157 60.081 15.996 52.879 15.996 45.170 L 15.996 26.117 C 15.996 22.913 18.593 20.315 21.798 20.315 L 36.919 20.315 C 50.875 20.315 61.605 29.614 62.459 41.916 C 63.680 59.512 45.316 73.300 26.980 63.667 Z"
          fill="#f4b400"
          className="stroke-zinc-900 dark:stroke-zinc-100"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d="M 57.208 123.685 L 75.349 123.685 C 85.095 123.685 93.831 117.674 97.314 108.572 L 127.549 29.561 C 129.255 25.101 125.961 20.315 121.187 20.315 L 103.046 20.315 C 93.300 20.315 84.563 26.325 81.081 35.428 L 50.846 114.439 C 49.140 118.899 52.433 123.685 57.208 123.685 Z"
          fill="#d92b1b"
          className="stroke-zinc-900 dark:stroke-zinc-100"
          strokeWidth="5"
          strokeLinejoin="round"
        />
      </svg>
      <span>{label}</span>
    </Link>
  );
}

export function TopBar({
  maxWidth = "max-w-4xl",
  actions,
}: {
  maxWidth?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85">
      <div aria-hidden="true" className="grid h-1 w-full grid-cols-4">
        <span className="bg-[#d92b1b]" />
        <span className="bg-[#f4b400]" />
        <span className="bg-[#1446a0]" />
        <span className="bg-zinc-900 dark:bg-zinc-100" />
      </div>
      <div
        className={`mx-auto flex h-14 w-full ${maxWidth} items-center justify-between gap-4 px-4 sm:px-6`}
      >
        <VeprMark />
        {actions ? (
          <nav className="flex items-center gap-2">{actions}</nav>
        ) : null}
      </div>
    </header>
  );
}

export function AuthShell({
  title,
  description,
  children,
  footer,
  maxWidth = "max-w-md",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-zinc-100/70 via-zinc-50 to-white px-4 py-12 dark:from-zinc-900/50 dark:via-zinc-950 dark:to-zinc-950">
      <div
        className={`w-full ${maxWidth} overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-md shadow-zinc-200/50 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none`}
      >
        <div aria-hidden="true" className="grid h-1.5 w-full grid-cols-4">
          <span className="bg-[#d92b1b]" />
          <span className="bg-[#f4b400]" />
          <span className="bg-[#1446a0]" />
          <span className="bg-zinc-900 dark:bg-zinc-100" />
        </div>

        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <div className="flex flex-col gap-3">
            <VeprMark />
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-2xl">
                {title}
              </h1>
              {description ? (
                <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {description}
                </p>
              ) : null}
            </div>
          </div>

          {children}

          {footer ? (
            <div className="border-t border-zinc-100 pt-4 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
