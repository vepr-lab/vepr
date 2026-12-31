import { getCurrentSession } from "@vepr/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  estimateReadTime,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TopBar,
} from "@/components/AuthShell";
import { Article } from "@/lib/models/Article";
import { bootstrap } from "@/lib/vepr";

function formatDate(value: Date | string | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

async function ArticleDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  await bootstrap();

  const { slug } = await params;

  const [article, { user }] = await Promise.all([
    Article.where("slug", slug).first(),
    getCurrentSession(),
  ]);

  if (!article) {
    notFound();
  }

  const data = article.toJSON();
  const ownerId = data.authorId ?? data.author_id;
  const isAuthor = Boolean(user && ownerId === user.id);

  if (!data.published && !isAuthor) {
    notFound();
  }

  const createdAt = formatDate(data.createdAt ?? data.created_at);
  const readTime = estimateReadTime(data.content);

  return (
    <>
      <TopBar
        maxWidth="max-w-3xl"
        actions={
          <>
            <Link
              href="/"
              className={`${SECONDARY_BUTTON_CLASS} px-3.5 py-2 text-xs`}
            >
              &larr; All articles
            </Link>
            {isAuthor ? (
              <Link
                href="/panel"
                className={`${PRIMARY_BUTTON_CLASS} px-3.5 py-2 text-xs`}
              >
                Edit in panel
              </Link>
            ) : null}
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
        <article className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{createdAt || "Recently published"}</span>
              <span aria-hidden="true">&middot;</span>
              <span>{readTime}</span>
              {!data.published ? (
                <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/20">
                  Draft preview
                </span>
              ) : null}
            </div>

            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-4xl">
              {data.title}
            </h1>

            {data.excerpt ? (
              <p className="mt-3 text-base leading-relaxed text-zinc-500 dark:text-zinc-400 sm:text-lg">
                {data.excerpt}
              </p>
            ) : null}

            <div className="mt-8 whitespace-pre-line border-t border-zinc-100 pt-8 text-base leading-8 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
              {data.content}
            </div>
          </div>
        </article>
      </div>
    </>
  );
}

export default function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="min-h-dvh bg-zinc-50/60 dark:bg-zinc-950">
      <Suspense
        fallback={
          <div className="mx-auto max-w-3xl space-y-4 px-4 py-10 sm:px-6">
            <div className="h-14 animate-pulse rounded-xl bg-zinc-200/70 dark:bg-zinc-800" />
            <div className="h-72 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
          </div>
        }
      >
        <ArticleDetail params={params} />
      </Suspense>
    </main>
  );
}
