import { getCurrentSession } from "@vepr/auth";
import Link from "next/link";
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
    month: "short",
    day: "numeric",
  });
}

async function BlogFeed() {
  await connection();
  await bootstrap();
  const [{ user }, articles] = await Promise.all([
    getCurrentSession(),
    Article.where("published", true).orderBy("created_at", "desc").get(),
  ]);

  return (
    <>
      <TopBar
        maxWidth="max-w-4xl"
        actions={
          user ? (
            <Link
              href="/panel"
              className={`${PRIMARY_BUTTON_CLASS} px-3.5 py-2 text-xs`}
            >
              Manage articles
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={`${SECONDARY_BUTTON_CLASS} px-3.5 py-2 text-xs`}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className={`${PRIMARY_BUTTON_CLASS} px-3.5 py-2 text-xs`}
              >
                Get started
              </Link>
            </>
          )
        }
      />

      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10 sm:px-6">
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-xl space-y-2">
              <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                @vepr/core · @vepr/orm · @vepr/auth
              </span>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-3xl">
                Engineering notes &amp; updates
              </h1>
              <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                A minimal micro-blog starter built with Vepr Clean Architecture,
                Active Record ORM, and Next.js App Router.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 text-right dark:border-zinc-800 dark:bg-zinc-950/70">
              <p className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {articles.length}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Published {articles.length === 1 ? "post" : "posts"}
              </p>
            </div>
          </div>
        </section>

        {articles.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              No published articles yet
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Sign in to the panel to write and publish your first post.
            </p>
            <div className="mt-5 inline-flex">
              <Link
                href={user ? "/panel" : "/login"}
                className={PRIMARY_BUTTON_CLASS}
              >
                {user ? "Go to panel" : "Sign in to write"}
              </Link>
            </div>
          </section>
        ) : (
          <section className="grid grid-cols-1 gap-4">
            {articles.map((article) => {
              const data = article.toJSON();
              const createdAt = formatDate(data.createdAt ?? data.created_at);
              const readTime = estimateReadTime(data.content);
              const preview =
                data.excerpt ||
                (data.content.length > 200
                  ? `${data.content.slice(0, 200)}...`
                  : data.content);

              return (
                <article
                  key={data.id}
                  className="group rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs transition duration-150 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <div className="flex items-center gap-2">
                      <span>{createdAt || "Published"}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>{readTime}</span>
                    </div>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      /{data.slug}
                    </span>
                  </div>

                  <h2 className="mt-3 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    <Link
                      href={`/articles/${data.slug}`}
                      className="underline-offset-4 group-hover:underline"
                    >
                      {data.title}
                    </Link>
                  </h2>

                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {preview}
                  </p>

                  <div className="mt-4 flex items-center justify-between">
                    <Link
                      href={`/articles/${data.slug}`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
                    >
                      <span>Read article</span>
                      <span className="transition-transform group-hover:translate-x-0.5">
                        &rarr;
                      </span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </>
  );
}

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-zinc-50/60 dark:bg-zinc-950">
      <Suspense
        fallback={
          <div className="mx-auto max-w-4xl space-y-4 px-4 py-10 sm:px-6">
            <div className="h-14 animate-pulse rounded-xl bg-zinc-200/70 dark:bg-zinc-800" />
            <div className="h-32 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
            <div className="h-40 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
          </div>
        }
      >
        <BlogFeed />
      </Suspense>
    </main>
  );
}
