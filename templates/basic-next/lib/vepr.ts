import { AuthServiceProvider, initEmailVerification } from "@vepr/auth";
import { Application, CacheServiceProvider, JOB_QUEUE } from "@vepr/core";
import { NextTransportServiceProvider } from "@vepr/core/next";
import { QueueServiceProvider } from "@vepr/core/queue";
import { MfaServiceProvider } from "@vepr/mfa";
import {
  DatabaseServiceProvider,
  MigrationServiceProvider,
  MigrationsConfigProvider,
} from "@vepr/orm";
import { MigrationCliServiceProvider } from "@vepr/orm/cli";
import { RbacServiceProvider } from "@vepr/rbac";
import { registerPublishArticleJob } from "./jobs/publish-article";
import { registerSendVerificationEmailJob } from "./jobs/send-verification-email";
import { createArticlesTable } from "./migrations/0001_create_articles_table";

export const app = Application.configure()
  .use(NextTransportServiceProvider)
  .use(CacheServiceProvider)
  .use((c) => new QueueServiceProvider(c, { worker: { enabled: true } }))
  .use(DatabaseServiceProvider)
  .use(MigrationCliServiceProvider)
  .use((c) => new MigrationsConfigProvider(c, [createArticlesTable]))
  .use(MigrationServiceProvider)
  .use(
    (c) =>
      new AuthServiceProvider(c, {
        routes: {
          signIn: "/login",
          signUp: "/register",
          forgotPassword: "/forgot-password",
          resetPassword: "/reset-password",
          verifyEmail: "/verify-email",
          afterLogin: "/panel",
          afterLogout: "/login",
        },
      }),
  )
  .use((c) => new RbacServiceProvider(c, {}))
  .use(
    (c) =>
      new MfaServiceProvider(c, {
        enabled: true,
        required: false,
        requireForOperations: ["delete_article"],
        verification: {
          defaultTtl: 300,
          ttlByOperation: { delete_article: 10 },
        },
        drivers: {
          totp: { enabled: true },
          passkey: {
            enabled: true,
            rpId: "localhost",
            rpName: "Vepr",
            origins: ["http://localhost:3000"],
          },
        },
      }),
  )
  .create();

let bootstrapPromise: Promise<void> | null = null;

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
