"use server";

import { checkSecurity, getCurrentSession } from "@vepr/auth";
import { app, JOB_QUEUE, validateInput } from "@vepr/core";
import { MFA_SERVICE } from "@vepr/mfa";
import { revalidatePath } from "next/cache";
import {
  AUTO_PUBLISH_DELAY_MS,
  schedulePublishArticle,
} from "@/lib/jobs/publish-article";
import { Article } from "@/lib/models/Article";
import {
  articleInputValidator,
  firstValidationError,
} from "@/lib/validation/schemas";
import { bootstrap } from "@/lib/vepr";

export interface ArticleActionState {
  error?: string;
  success?: string;
  challengeId?: string;
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "article";
}

async function generateUniqueSlug(title: string): Promise<string> {
  const base = slugify(title);
  const existing = await Article.where("slug", base).first();
  if (!existing) {
    return base;
  }
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base}-${suffix}`;
}

async function requireOwnedArticle(articleId: string, userId: string) {
  const article = await Article.find(articleId);
  if (!article) {
    return null;
  }
  const ownerId =
    (article as any).authorId ?? (article as any).author_id ?? null;
  if (ownerId !== userId) {
    return null;
  }
  return article;
}

async function requireVerifiedUser() {
  const { session, user } = await getCurrentSession();
  if (!session || !user) {
    return {
      error: "You must be signed in.",
      user: null,
    };
  }

  const security = await checkSecurity(session, user);
  if (!security.satisfied) {
    return {
      error: "Please verify your email address before managing articles.",
      user: null,
    };
  }
  return { error: null, user };
}

export async function createArticleAction(
  _prevState: ArticleActionState,
  formData: FormData,
): Promise<ArticleActionState> {
  try {
    await bootstrap();
    const auth = await requireVerifiedUser();
    if (!auth.user) {
      return { error: auth.error };
    }
    const user = auth.user;

    const validated = await validateInput(articleInputValidator, {
      title: formData.get("title"),
      excerpt: formData.get("excerpt"),
      content: formData.get("content"),
      published: formData.get("published") === "on",
    });

    if (!validated.success) {
      return { error: firstValidationError(validated.error) };
    }

    const { title, excerpt, content, published } = validated.data;
    const autoPublish = !published && formData.get("autoPublish") === "on";
    const slug = await generateUniqueSlug(title);

    const article = await Article.create({
      title,
      slug,
      excerpt,
      content,
      published,
      authorId: user.id,
    });

    if (autoPublish) {
      const queue = await appContainerResolveQueue();
      await schedulePublishArticle(queue, article.id, AUTO_PUBLISH_DELAY_MS);
    }

    revalidatePath("/");
    revalidatePath("/panel");
    revalidatePath(`/articles/${slug}`);

    return {
      success: published
        ? "Article published."
        : autoPublish
          ? "Draft saved. Scheduled for automatic publishing in 60s."
          : "Draft saved.",
    };
  } catch (err: any) {
    return { error: err?.message || "Failed to create article." };
  }
}

export async function updateArticleAction(
  _prevState: ArticleActionState,
  formData: FormData,
): Promise<ArticleActionState> {
  try {
    await bootstrap();
    const auth = await requireVerifiedUser();
    if (!auth.user) {
      return { error: auth.error };
    }
    const user = auth.user;

    const id = String(formData.get("id") ?? "").trim();
    if (!id) {
      return { error: "Article ID is required." };
    }

    const validated = await validateInput(articleInputValidator, {
      title: formData.get("title"),
      excerpt: formData.get("excerpt"),
      content: formData.get("content"),
      published: formData.get("published") === "on",
    });

    if (!validated.success) {
      return { error: firstValidationError(validated.error) };
    }

    const { title, excerpt, content, published } = validated.data;

    const article = await requireOwnedArticle(id, user.id);
    if (!article) {
      return { error: "Article not found." };
    }

    await article.update({
      title,
      excerpt,
      content,
      published,
    });

    const slug = (article as any).slug;
    revalidatePath("/");
    revalidatePath("/panel");
    if (slug) {
      revalidatePath(`/articles/${slug}`);
    }

    return { success: "Article updated." };
  } catch (err: any) {
    return { error: err?.message || "Failed to update article." };
  }
}

export async function togglePublishArticleAction(
  formData: FormData,
): Promise<void> {
  await bootstrap();
  const auth = await requireVerifiedUser();
  if (!auth.user) {
    return;
  }
  const user = auth.user;

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return;
  }

  const article = await requireOwnedArticle(id, user.id);
  if (!article) {
    return;
  }

  const currentPublished = Boolean((article as any).published);
  await article.update({ published: !currentPublished });

  const slug = (article as any).slug;
  revalidatePath("/");
  revalidatePath("/panel");
  if (slug) {
    revalidatePath(`/articles/${slug}`);
  }
}

export async function deleteArticleAction(
  _prevState: ArticleActionState,
  formData: FormData,
): Promise<ArticleActionState> {
  try {
    await bootstrap();
    const auth = await requireVerifiedUser();
    if (!auth.user) {
      return { error: auth.error };
    }
    const user = auth.user;

    const id = String(formData.get("id") ?? "").trim();
    if (!id) {
      return { error: "Article ID is required." };
    }

    const article = await requireOwnedArticle(id, user.id);
    if (!article) {
      return { error: "Article not found." };
    }

    const { session } = await getCurrentSession();
    const sessionId = session?.id ?? "";
    const mfa = await app(MFA_SERVICE);
    const mfaResult = await mfa.require({
      userId: user.id,
      sessionId,
      operation: "delete_article",
    });

    if (mfaResult.status === "verification_required") {
      return {
        error: "MFA verification required to delete this article.",
        challengeId: mfaResult.challengeId,
      };
    }
    if (
      mfaResult.status === "enrollment_required" ||
      mfaResult.status === "enrollment_grace"
    ) {
      return {
        error: "Please enroll MFA before deleting articles.",
      };
    }

    const slug = (article as any).slug;
    await article.delete();

    revalidatePath("/");
    revalidatePath("/panel");
    if (slug) {
      revalidatePath(`/articles/${slug}`);
    }

    return { success: "Article deleted." };
  } catch (err: any) {
    return { error: err?.message || "Failed to delete article." };
  }
}

async function appContainerResolveQueue() {
  const { app } = await import("@/lib/vepr");
  return app.container.resolve(JOB_QUEUE);
}

export async function verifyMfaChallengeAction(
  challengeId: string,
  code: string,
): Promise<ArticleActionState> {
  try {
    await bootstrap();
    const mfa = await app(MFA_SERVICE);
    const ok = await mfa.verifyChallenge(challengeId, code.trim());
    if (!ok) return { error: "Invalid MFA code." };
    return { success: "MFA verified." };
  } catch (err: any) {
    return { error: err?.message || "MFA verification failed." };
  }
}

export async function schedulePublishArticleAction(
  formData: FormData,
): Promise<void> {
  await bootstrap();
  const auth = await requireVerifiedUser();
  if (!auth.user) {
    return;
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return;
  }

  const article = await requireOwnedArticle(id, auth.user.id);
  if (!article || article.published) {
    return;
  }

  const queue = await appContainerResolveQueue();
  await schedulePublishArticle(queue, id, AUTO_PUBLISH_DELAY_MS);
}
