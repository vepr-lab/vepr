import { sendVerificationEmail } from "@vepr/auth";
import type { IJobQueue } from "@vepr/core";

export const SEND_VERIFICATION_EMAIL_JOB = "auth:send-verification-email";
export const VERIFICATION_EMAIL_DELAY_MS = 30_000;

export interface SendVerificationEmailPayload {
  email: string;
  code: string;
}

/**
 * Registers the delayed email verification sender job handler on the queue.
 */
export function registerSendVerificationEmailJob(queue: IJobQueue): void {
  queue.registerHandler<SendVerificationEmailPayload>(
    SEND_VERIFICATION_EMAIL_JOB,
    async (payload) => {
      await sendVerificationEmail(payload.email, payload.code);
      console.log(
        `[vepr:queue] Sent verification email to "${payload.email}".`,
      );
    },
  );
}

/**
 * Enqueues a verification email job with a default 30s delay.
 */
export async function scheduleVerificationEmail(
  queue: IJobQueue,
  email: string,
  code: string,
  delayMs = VERIFICATION_EMAIL_DELAY_MS,
): Promise<string> {
  return queue.enqueue<SendVerificationEmailPayload>(
    SEND_VERIFICATION_EMAIL_JOB,
    { email, code },
    { delayMs, maxRetries: 2, backoffMs: 5_000 },
  );
}
