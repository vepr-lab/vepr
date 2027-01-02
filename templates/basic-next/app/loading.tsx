export default function Loading() {
  return (
    <main className="min-h-dvh bg-zinc-50/60 dark:bg-zinc-950">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10 sm:px-6">
        <div className="h-14 animate-pulse rounded-xl bg-zinc-200/70 dark:bg-zinc-800" />
        <div className="h-32 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
        <div className="h-40 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
      </div>
    </main>
  );
}
