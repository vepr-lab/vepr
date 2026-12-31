import { AppError } from "@vepr/core";
import type { IMailer } from "./mailer.js";

/**
 * Typed boundary between the mail use cases and their consumers
 * (facades, application services).
 *
 * The composition root (`MailServiceProvider`) selects the mail
 * transport once at boot and binds it here.
 */
export interface MailContext {
  mailer: IMailer;
}

const globalForMailContext = globalThis as unknown as {
  __VEPR_MAIL_CONTEXT__?: MailContext;
};

/**
 * Binds the resolved mail services. Called once by the composition root.
 */
export function bindMailContext(context: MailContext): void {
  globalForMailContext.__VEPR_MAIL_CONTEXT__ = context;
}

/**
 * Returns the bound mail services.
 *
 * @throws If the mail service provider has not booted yet.
 */
export function mailContext(): MailContext {
  const context = globalForMailContext.__VEPR_MAIL_CONTEXT__;
  if (!context) {
    throw AppError.Internal(
      "[Mail] Context is not bound. MailServiceProvider must boot before the mail facades are used.",
    );
  }
  return context;
}
