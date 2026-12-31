import { initEmailVerification } from "@vepr/auth";
import { Application, CacheServiceProvider, JOB_QUEUE } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";
import { DatabaseServiceProvider } from "@vepr/orm";
import { MigrationCliServiceProvider } from "@vepr/orm/cli";
import { registerPublishArticleJob } from "./jobs/publish-article";
import { registerSendVerificationEmailJob } from "./jobs/send-verification-email";
import { createArticlesTable } from "./migrations/0001_create_articles_table";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .use(CacheServiceProvider)
  .withQueue({ worker: { enabled: true } })
  .use(DatabaseServiceProvider)
  .use(MigrationCliServiceProvider)
  .withMigrations([createArticlesTable])
  .withAuth({
    routes: {
      signIn: "/login",
      signUp: "/register",
      forgotPassword: "/forgot-password",
      resetPassword: "/reset-password",
      verifyEmail: "/verify-email",
      afterLogin: "/panel",
      afterLogout: "/login",
    },
  })
  .create();

let bootstrapPromise: Promise<void> | null = null;

/**
 * Main system bootstrap function.
 * Safe for concurrent invocations across layouts, pages, and server actions.
 */
export async function bootstrap(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await app.bootstrap();
      const queue = await app.container.resolve(JOB_QUEUE);
      registerPublishArticleJob(queue);
      registerSendVerificationEmailJob(queue);
      await initEmailVerification();
    })().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
