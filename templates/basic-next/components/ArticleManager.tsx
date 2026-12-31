"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  createArticleAction,
  deleteArticleAction,
  schedulePublishArticleAction,
  togglePublishArticleAction,
  updateArticleAction,
} from "@/app/actions/articles";
import {
  FormAlert,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/AuthShell";

export interface SerializedArticle {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  published: boolean;
  createdAt: string;
}

function ArticleFormFields({
  defaultValues,
}: {
  defaultValues?: Partial<SerializedArticle>;
}) {
  return (
    <>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        <span>Title</span>
        <input
          name="title"
          type="text"
          required
          defaultValue={defaultValues?.title ?? ""}
          placeholder="Getting started with Vepr"
          className={INPUT_CLASS}
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        <span>Excerpt (optional)</span>
        <input
          name="excerpt"
          type="text"
          defaultValue={defaultValues?.excerpt ?? ""}
          placeholder="Short summary shown on the blog feed"
          className={INPUT_CLASS}
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        <span>Content</span>
        <textarea
          name="content"
          rows={5}
          required
          defaultValue={defaultValues?.content ?? ""}
          placeholder="Write your article..."
          className={INPUT_CLASS}
        />
      </label>

      <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
        <input
          name="published"
          type="checkbox"
          defaultChecked={defaultValues?.published ?? true}
          className="size-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700"
        />
        <span>Published (visible on the public blog)</span>
      </label>

      {defaultValues === undefined ? (
        <label className="inline-flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <input
            name="autoPublish"
            type="checkbox"
            className="size-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 dark:border-zinc-700"
          />
          <span>Auto-publish in 60s (when saved as draft)</span>
        </label>
      ) : null}
    </>
  );
}

function ArticleRow({ article }: { article: SerializedArticle }) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState(
    updateArticleAction,
    {},
  );

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={
                article.published
                  ? "inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/20"
                  : "inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/20"
              }
            >
              {article.published ? "Published" : "Draft"}
            </span>
            {article.createdAt ? (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {article.createdAt}
              </span>
            ) : null}
          </div>

          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            <Link
              href={`/articles/${article.slug}`}
              className="hover:underline underline-offset-4"
            >
              {article.title}
            </Link>
          </h3>

          {article.excerpt ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {article.excerpt}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditing((prev) => !prev)}
            className={`${SECONDARY_BUTTON_CLASS} px-3 py-1.5 text-xs`}
          >
            {editing ? "Close" : "Edit"}
          </button>

          <form action={togglePublishArticleAction}>
            <input type="hidden" name="id" value={article.id} />
            <button
              type="submit"
              className={`${SECONDARY_BUTTON_CLASS} px-3 py-1.5 text-xs`}
            >
              {article.published ? "Unpublish" : "Publish"}
            </button>
          </form>

          {!article.published ? (
            <form action={schedulePublishArticleAction}>
              <input type="hidden" name="id" value={article.id} />
              <button
                type="submit"
                className={`${SECONDARY_BUTTON_CLASS} px-3 py-1.5 text-xs`}
              >
                Publish in 60s
              </button>
            </form>
          ) : null}

          <form action={deleteArticleAction}>
            <input type="hidden" name="id" value={article.id} />
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950/50"
            >
              Delete
            </button>
          </form>
        </div>
      </div>

      {editing ? (
        <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          {updateState.error ? (
            <div className="mb-3">
              <FormAlert variant="error" message={updateState.error} />
            </div>
          ) : null}
          {updateState.success ? (
            <div className="mb-3">
              <FormAlert variant="success" message={updateState.success} />
            </div>
          ) : null}

          <form action={updateAction} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={article.id} />
            <ArticleFormFields defaultValues={article} />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={updating}
                className={`${PRIMARY_BUTTON_CLASS} sm:w-auto`}
              >
                {updating ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default function ArticleManager({
  articles,
}: {
  articles: SerializedArticle[];
}) {
  const [createState, createAction, creating] = useActionState(
    createArticleAction,
    {},
  );

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
      <section className="lg:sticky lg:top-20 lg:col-span-5">
        <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div aria-hidden="true" className="grid h-1 w-full grid-cols-4">
            <span className="bg-[#d92b1b]" />
            <span className="bg-[#f4b400]" />
            <span className="bg-[#1446a0]" />
            <span className="bg-zinc-900 dark:bg-zinc-100" />
          </div>

          <div className="p-6">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              New article
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Write a post or save it as a draft.
            </p>

            <div className="mt-4 space-y-3">
              {createState.error ? (
                <FormAlert variant="error" message={createState.error} />
              ) : null}
              {createState.success ? (
                <FormAlert variant="success" message={createState.success} />
              ) : null}
            </div>

            <form action={createAction} className="mt-4 flex flex-col gap-4">
              <ArticleFormFields />
              <button
                type="submit"
                disabled={creating}
                className={`${PRIMARY_BUTTON_CLASS} w-full`}
              >
                {creating ? "Saving..." : "Create article"}
              </button>
            </form>
          </div>
        </div>
      </section>

      <section className="space-y-4 lg:col-span-7">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Your articles ({articles.length})
          </h2>
        </div>

        {articles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            You have not created any articles yet.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {articles.map((article) => (
              <ArticleRow key={article.id} article={article} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
