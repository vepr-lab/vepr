import { checkSecurity, getCurrentSession } from "@vepr/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { logoutAction } from "@/app/actions/auth";
import ArticleManager, {
  type SerializedArticle,
} from "@/components/ArticleManager";
import { SECONDARY_BUTTON_CLASS, TopBar } from "@/components/AuthShell";
import { Article } from "@/lib/models/Article";
import { bootstrap } from "@/lib/vepr";

function formatDate(value: Date | string | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

async function PanelContent() {
  await connection();
  await bootstrap();
  const { session, user } = await getCurrentSession();
  if (!session || !user) {
    redirect("/login");
  }

  const security = await checkSecurity(session, user, "/login", "/panel");
  if (!security.satisfied) {
    redirect(
      ("redirect" in security ? security.redirect : undefined) ?? "/login",
    );
  }

  const rows = await Article.where("author_id", user.id)
    .orderBy("created_at", "desc")
    .get();

  const articles: SerializedArticle[] = rows.map((row) => {
    const data = row.toJSON();
    return {
      id: data.id,
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt ?? null,
      content: data.content,
      published: Boolean(data.published),
      createdAt: formatDate(data.createdAt ?? data.created_at),
    };
  });

  const publishedCount = articles.filter((a) => a.published).length;
  const draftCount = articles.length - publishedCount;

  return (
    <>
      <TopBar
        maxWidth="max-w-5xl"
        actions={
          <>
            <span className="hidden text-xs text-zinc-500 dark:text-zinc-400 sm:inline">
              {user.email}
            </span>
            <Link
              href="/"
              className={`${SECONDARY_BUTTON_CLASS} px-3.5 py-2 text-xs`}
            >
              View blog
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className={`${SECONDARY_BUTTON_CLASS} px-3.5 py-2 text-xs`}
              >
                Sign out
              </button>
            </form>
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-2xl">
                Editorial Panel
              </h1>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/20">
                Verified
              </span>
            </div>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Signed in as{" "}
              <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                {user.name}
              </strong>{" "}
              ({user.email})
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <p className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {articles.length}
              </p>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Total
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <p className="text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {publishedCount}
              </p>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Published
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <p className="text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {draftCount}
              </p>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Drafts
              </p>
            </div>
          </div>
        </section>

        <ArticleManager articles={articles} />
      </div>
    </>
  );
}

export default function PanelPage() {
  return (
    <main className="min-h-dvh bg-zinc-50/60 dark:bg-zinc-950">
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
            <div className="h-14 animate-pulse rounded-xl bg-zinc-200/70 dark:bg-zinc-800" />
            <div className="h-24 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-80 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800 lg:col-span-5" />
              <div className="h-80 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800 lg:col-span-7" />
            </div>
          </div>
        }
      >
        <PanelContent />
      </Suspense>
    </main>
  );
}
