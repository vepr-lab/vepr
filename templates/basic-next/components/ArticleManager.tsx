"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import {
  createArticleAction,
  deleteArticleAction,
  schedulePublishArticleAction,
  togglePublishArticleAction,
  updateArticleAction,
} from "@/app/actions/articles";
import { FormAlert } from "@/components/AuthShell";
import { useMfaDialog } from "@/components/MfaDialog";
import { useMfaSetup } from "@/components/MfaSetupDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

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
      <label
        htmlFor="title"
        className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
      >
        <span>Title</span>
        <Input
          id="title"
          name="title"
          type="text"
          required
          defaultValue={defaultValues?.title ?? ""}
          placeholder="Getting started with Vepr"
        />
      </label>

      <label
        htmlFor="excerpt"
        className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
      >
        <span>Excerpt (optional)</span>
        <Input
          id="excerpt"
          name="excerpt"
          type="text"
          defaultValue={defaultValues?.excerpt ?? ""}
          placeholder="Short summary shown on the blog feed"
        />
      </label>

      <label
        htmlFor="content"
        className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
      >
        <span>Content</span>
        <Textarea
          id="content"
          name="content"
          rows={5}
          required
          defaultValue={defaultValues?.content ?? ""}
          placeholder="Write your article..."
        />
      </label>

      <label
        htmlFor="published"
        className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300"
      >
        <Checkbox
          id="published"
          name="published"
          defaultChecked={defaultValues?.published ?? true}
        />
        <span>Published (visible on the public blog)</span>
      </label>

      {defaultValues === undefined ? (
        <label
          htmlFor="autoPublish"
          className="inline-flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"
        >
          <Checkbox id="autoPublish" name="autoPublish" />
          <span>Auto-publish in 60s (when saved as draft)</span>
        </label>
      ) : null}
    </>
  );
}

function DeleteArticleButton({ articleId }: { articleId: string }) {
  const [state, action, pending] = useActionState(deleteArticleAction, {});
  const { requestMfa } = useMfaDialog();
  const { openSetup } = useMfaSetup();

  useEffect(() => {
    if (state.challengeId) {
      requestMfa(state.challengeId).then((ok) => {
        if (ok) {
          const fd = new FormData();
          fd.set("id", articleId);
          action(fd);
        }
      });
    }
  }, [state.challengeId, requestMfa, articleId, action]);

  useEffect(() => {
    if (state.error?.toLowerCase().includes("enroll mfa")) {
      openSetup();
    }
  }, [state.error, openSetup]);

  return (
    <div className="flex flex-col items-end gap-1">
      <form action={action}>
        <input type="hidden" name="id" value={articleId} />
        <Button
          type="submit"
          variant="destructive"
          size="sm"
          disabled={pending}
        >
          {pending ? "Deleting..." : "Delete"}
        </Button>
      </form>
      {state.error && !state.challengeId ? (
        <span className="text-xs text-red-600">{state.error}</span>
      ) : null}
      {state.success ? (
        <span className="text-xs text-green-600">{state.success}</span>
      ) : null}
    </div>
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
            <Badge variant={article.published ? "default" : "secondary"}>
              {article.published ? "Published" : "Draft"}
            </Badge>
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditing((prev) => !prev)}
          >
            {editing ? "Close" : "Edit"}
          </Button>

          <form action={togglePublishArticleAction}>
            <input type="hidden" name="id" value={article.id} />
            <Button type="submit" variant="outline" size="sm">
              {article.published ? "Unpublish" : "Publish"}
            </Button>
          </form>

          {!article.published ? (
            <form action={schedulePublishArticleAction}>
              <input type="hidden" name="id" value={article.id} />
              <Button type="submit" variant="outline" size="sm">
                Publish in 60s
              </Button>
            </form>
          ) : null}

          <DeleteArticleButton articleId={article.id} />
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
              <Button type="submit" disabled={updating}>
                {updating ? "Saving..." : "Save changes"}
              </Button>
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
              <Button type="submit" disabled={creating} className="w-full">
                {creating ? "Saving..." : "Create article"}
              </Button>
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
