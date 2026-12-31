import type { IJobQueue } from "@vepr/core";
import { Article } from "@/lib/models/Article";

export const PUBLISH_ARTICLE_JOB = "article:publish";
export const AUTO_PUBLISH_DELAY_MS = 60_000;

export interface PublishArticlePayload {
  articleId: string;
}

/**
 * Registers the delayed article publishing job handler on the queue.
 */
export function registerPublishArticleJob(queue: IJobQueue): void {
  queue.registerHandler<PublishArticlePayload>(
    PUBLISH_ARTICLE_JOB,
    async (payload) => {
      const article = await Article.find(payload.articleId);
      if (!article) {
        return;
      }

      if (!article.published) {
        await article.update({ published: true });
        console.log(
          `[vepr:queue] Auto-published article "${article.title}" (${article.id}).`,
        );
      }
    },
  );
}

/**
 * Enqueues an automatic article publish job with a default 60s delay.
 */
export async function schedulePublishArticle(
  queue: IJobQueue,
  articleId: string,
  delayMs = AUTO_PUBLISH_DELAY_MS,
): Promise<string> {
  return queue.enqueue<PublishArticlePayload>(
    PUBLISH_ARTICLE_JOB,
    { articleId },
    { delayMs, maxRetries: 2, backoffMs: 5_000 },
  );
}
