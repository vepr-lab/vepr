import { AppError } from "@vepr/core";
import {
  type AuthConfig,
  type AuthJobRetryConfig,
  type AuthNotificationTemplateConfig,
  type AuthRoutesConfig,
  DEFAULT_AUTH_ROUTES,
  type OAuthProviderConfig,
} from "../entities.js";

export interface ResolvedCredentialsConfig {
  enabled: boolean;
  registration: boolean;
  passwordReset: boolean;
  emailVerification: boolean;
}

export interface ResolvedOAuthConfig {
  enabled: boolean;
  providers: Record<string, OAuthProviderConfig>;
  fetch?: typeof fetch;
}

export interface ResolvedJobOptions {
  maxRetries: number;
  backoffMs: number;
  delayMs: number;
}

export interface ResolvedBackgroundConfig {
  enabled: boolean;
  outbox: {
    batchSize: number;
    lockTimeoutMs: number;
    retryDelayMs: number;
    maxRetryDelayMs: number;
  };
  jobs: {
    notification: ResolvedJobOptions;
    maintenance: ResolvedJobOptions;
    outboxDispatch: ResolvedJobOptions;
  };
  maintenance: {
    enabled: boolean;
    intervalMs: number;
    sessionsCleanup: boolean;
    tokensCleanup: boolean;
    lockTimeoutMs: number;
    notificationRetentionDays: number;
  };
}

export interface ResolvedNotificationsConfig {
  enabled: boolean;
  securityAlerts: boolean;
  newLoginAlerts: boolean;
  loginAlertWindowSeconds: number;
  suspiciousLoginWindowSeconds: number;
  locale: string;
  retentionDays: number;
  templates: Record<
    string,
    (data: Record<string, any>) => AuthNotificationTemplateConfig
  >;
}

export interface ResolvedAuthConfig {
  routes: AuthRoutesConfig;
  autoMigrate: boolean;
  sessions: { enabled: boolean };
  credentials: ResolvedCredentialsConfig;
  oauth: ResolvedOAuthConfig;
  strategies: Record<string, Record<string, any> | undefined>;
  background: ResolvedBackgroundConfig;
  notifications: ResolvedNotificationsConfig;
}

export function resolveAuthConfig(config?: AuthConfig): ResolvedAuthConfig {
  const rawStrategies = config?.strategies ?? {};
  const rawCredentials = rawStrategies.credentials ?? {};
  const rawOAuth = rawStrategies.oauth ?? {};

  const credentials: ResolvedCredentialsConfig = {
    enabled: rawCredentials.enabled ?? true,
    registration: rawCredentials.registration ?? true,
    passwordReset: rawCredentials.passwordReset ?? true,
    emailVerification: rawCredentials.emailVerification ?? true,
  };

  const oauthEnabled = rawOAuth.enabled ?? false;
  const providers = rawOAuth.providers ?? {};

  if (oauthEnabled) {
    const providerIds = Object.keys(providers).filter(
      (id) => providers[id]?.enabled !== false,
    );
    if (providerIds.length === 0) {
      throw AppError.Validation(
        'OAuth strategy is enabled but no providers are configured. Add providers under "strategies.oauth.providers".',
      );
    }
    for (const id of providerIds) {
      const provider = providers[id];
      if (!provider?.clientId) {
        throw AppError.Validation(
          `OAuth provider "${id}" is missing clientId.`,
        );
      }
      if (!provider?.clientSecret) {
        throw AppError.Validation(
          `OAuth provider "${id}" is missing clientSecret.`,
        );
      }
    }
  }

  const customStrategies: Record<string, Record<string, any> | undefined> = {};
  for (const [id, value] of Object.entries(rawStrategies)) {
    if (id === "credentials" || id === "oauth") continue;
    customStrategies[id] = value;
  }

  const rawBackground = config?.background ?? {};
  const jobOptions = (
    raw: AuthJobRetryConfig | undefined,
    defaults: ResolvedJobOptions,
  ): ResolvedJobOptions => ({
    maxRetries: Math.max(0, raw?.maxRetries ?? defaults.maxRetries),
    backoffMs: Math.max(0, raw?.backoffMs ?? defaults.backoffMs),
    delayMs: Math.max(0, raw?.delayMs ?? defaults.delayMs),
  });

  const background: ResolvedBackgroundConfig = {
    enabled: rawBackground.enabled ?? true,
    outbox: {
      batchSize: Math.max(1, rawBackground.outbox?.batchSize ?? 50),
      lockTimeoutMs: Math.max(
        1_000,
        rawBackground.outbox?.lockTimeoutMs ?? 60_000,
      ),
      retryDelayMs: Math.max(0, rawBackground.outbox?.retryDelayMs ?? 5_000),
      maxRetryDelayMs: Math.max(
        0,
        rawBackground.outbox?.maxRetryDelayMs ?? 60_000,
      ),
    },
    jobs: {
      notification: jobOptions(rawBackground.jobs?.notification, {
        maxRetries: 3,
        backoffMs: 30_000,
        delayMs: 0,
      }),
      maintenance: jobOptions(rawBackground.jobs?.maintenance, {
        maxRetries: 1,
        backoffMs: 60_000,
        delayMs: 0,
      }),
      outboxDispatch: jobOptions(rawBackground.jobs?.outboxDispatch, {
        maxRetries: 1,
        backoffMs: 60_000,
        delayMs: 0,
      }),
    },
    maintenance: {
      enabled: rawBackground.maintenance?.enabled ?? true,
      intervalMs: Math.max(
        1_000,
        rawBackground.maintenance?.intervalMs ?? 3_600_000,
      ),
      sessionsCleanup: rawBackground.maintenance?.sessionsCleanup ?? true,
      tokensCleanup: rawBackground.maintenance?.tokensCleanup ?? true,
      lockTimeoutMs: Math.max(
        10_000,
        rawBackground.maintenance?.lockTimeoutMs ?? 300_000,
      ),
      notificationRetentionDays: Math.max(
        0,
        rawBackground.maintenance?.notificationRetentionDays ?? 7,
      ),
    },
  };

  const rawNotifications = config?.notifications ?? {};
  const notifications: ResolvedNotificationsConfig = {
    enabled: rawNotifications.enabled ?? true,
    securityAlerts: rawNotifications.securityAlerts ?? true,
    newLoginAlerts: rawNotifications.newLoginAlerts ?? true,
    loginAlertWindowSeconds: Math.max(
      1,
      rawNotifications.loginAlertWindowSeconds ?? 900,
    ),
    suspiciousLoginWindowSeconds: Math.max(
      1,
      rawNotifications.suspiciousLoginWindowSeconds ?? 900,
    ),
    locale: rawNotifications.locale ?? "en",
    retentionDays: Math.max(
      0,
      rawNotifications.retentionDays ??
        rawBackground.maintenance?.notificationRetentionDays ??
        7,
    ),
    templates: rawNotifications.templates ?? {},
  };

  return {
    routes: { ...DEFAULT_AUTH_ROUTES, ...config?.routes },
    autoMigrate: config?.autoMigrate ?? true,
    sessions: { enabled: config?.sessions?.enabled ?? true },
    credentials,
    oauth: {
      enabled: oauthEnabled,
      providers,
      fetch: rawOAuth.fetch,
    },
    strategies: customStrategies,
    background,
    notifications,
  };
}
