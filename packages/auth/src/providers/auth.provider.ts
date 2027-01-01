import {
  CACHE_PROVIDER,
  COOKIE_STORE,
  ConfigService,
  Container,
  container as defaultContainer,
  EVENT_BUS,
  eventBus as globalEventBus,
  type ICacheProvider,
  type ICookieStore,
  type IEventBus,
  type IJobQueue,
  JOB_QUEUE,
  ServiceProvider,
} from "@vepr/core";
import { isDatabaseInitialized } from "@vepr/orm";
import { AuthService } from "../auth.service.js";
import {
  AUTH_MAINTENANCE_SCHEDULER,
  AUTH_MAINTENANCE_SERVICE,
  AUTH_NOTIFICATION_DISPATCHER,
  AUTH_NOTIFICATION_STORE,
  AUTH_OUTBOX_SERVICE,
  AuthMaintenanceScheduler,
  AuthMaintenanceService,
  AuthOutboxService,
  registerAuthJobHandlers,
} from "../background/index.js";
import {
  AesSecretCipher,
  BcryptPasswordHasher,
  type IPasswordHasher,
  type ISecretCipher,
  type ITokenGenerator,
  OsloTokenGenerator,
  PASSWORD_HASHER,
  SECRET_CIPHER,
  TOKEN_GENERATOR,
} from "../crypto/index.js";
import { type AuthConfig, DEFAULT_AUTH_ROUTES } from "../entities.js";
import { bindAuthContext } from "../extensibility/index.js";
import {
  ActiveRecordIdentityRepository,
  IDENTITY_MANAGER,
  IDENTITY_REPOSITORY,
  IdentityManager,
  type IIdentityRepository,
} from "../identity/index.js";
import { runAuthMigrations } from "../migrations/index.js";
import {
  AUTH_NOTIFICATION_SERVICE,
  AuthNotificationDispatcher,
  AuthNotificationEventSubscriber,
  AuthNotificationStore,
  DefaultAuthNotificationService,
  type IAuthNotificationService,
  type IMailerLike,
} from "../notifications/index.js";
import {
  ActiveRecordPasswordResetRepository,
  type IPasswordResetRepository,
  PASSWORD_RESET_REPOSITORY,
  PasswordResetService,
} from "../password-reset/index.js";
import {
  ActiveRecordSessionRepository,
  SESSION_REPOSITORY,
  SessionService,
} from "../sessions/index.js";
import { isSystemInstalled } from "../setup.js";
import {
  ActiveRecordOAuthStateRepository,
  type AuthStrategyContext,
  authStrategyRegistry,
  CredentialsStrategy,
  type IOAuthStateRepository,
  OAUTH_STATE_REPOSITORY,
  OAuthStrategy,
  type ResolvedAuthConfig,
  resolveAuthConfig,
} from "../strategies/index.js";
import { AUTH_ROUTES, ROUTER_SERVICE } from "../tokens.js";
import {
  ActiveRecordUserRepository,
  USER_REPOSITORY,
  UserService,
} from "../users/index.js";
import {
  ActiveRecordEmailVerificationRepository,
  EMAIL_VERIFICATION_REPOSITORY,
  EmailVerificationService,
} from "../verification/index.js";

export class AuthServiceProvider extends ServiceProvider {
  private config?: AuthConfig;
  private resolved?: ResolvedAuthConfig;
  private jobHandlerRegistration?: Promise<void>;
  private notificationSubscriber?: AuthNotificationEventSubscriber;

  constructor(container?: Container, config?: AuthConfig) {
    super(container ?? defaultContainer);
    this.config = config;
  }

  private getResolvedConfig(): ResolvedAuthConfig {
    if (!this.resolved) {
      this.resolved = resolveAuthConfig(this.config);
    }
    return this.resolved;
  }

  register(): void {
    const resolved = this.getResolvedConfig();
    const routes = resolved.routes;
    this.container.register({
      token: AUTH_ROUTES,
      useValue: routes,
    });

    // Password hasher is required only by the credentials strategy.
    if (resolved.credentials.enabled) {
      this.container.register({
        token: PASSWORD_HASHER,
        useFactory: async (c: Container) => {
          let config: ConfigService | undefined;
          try {
            if (c && typeof c.resolve === "function" && c.has(ConfigService)) {
              config = await c.resolve(ConfigService);
            }
          } catch {}
          const roundsRaw = config?.get("AUTH_BCRYPT_ROUNDS");
          const minLengthRaw = config?.get("AUTH_PASSWORD_MIN_LENGTH");
          const rounds = roundsRaw ? parseInt(roundsRaw, 10) : undefined;
          const minLength = minLengthRaw
            ? parseInt(minLengthRaw, 10)
            : undefined;
          return new BcryptPasswordHasher(rounds, minLength);
        },
        inject: [Container],
        singleton: true,
      });
    }

    this.container.register({
      token: TOKEN_GENERATOR,
      useClass: OsloTokenGenerator,
      singleton: true,
    });

    this.container.register({
      token: SECRET_CIPHER,
      useClass: AesSecretCipher,
      singleton: true,
    });

    // Repositories
    this.container.register({
      token: USER_REPOSITORY,
      useClass: ActiveRecordUserRepository,
      singleton: true,
    });

    this.container.register({
      token: SESSION_REPOSITORY,
      useClass: ActiveRecordSessionRepository,
      singleton: true,
    });

    this.container.register({
      token: PASSWORD_RESET_REPOSITORY,
      useClass: ActiveRecordPasswordResetRepository,
      singleton: true,
    });

    this.container.register({
      token: EMAIL_VERIFICATION_REPOSITORY,
      useClass: ActiveRecordEmailVerificationRepository,
      singleton: true,
    });

    this.container.register({
      token: IDENTITY_REPOSITORY,
      useClass: ActiveRecordIdentityRepository,
      singleton: true,
    });

    this.container.register({
      token: OAUTH_STATE_REPOSITORY,
      useClass: ActiveRecordOAuthStateRepository,
      singleton: true,
    });

    this.container.register({
      token: IDENTITY_MANAGER,
      useFactory: async () => {
        const repo =
          await this.container.resolve<IIdentityRepository>(
            IDENTITY_REPOSITORY,
          );
        return new IdentityManager(repo);
      },
      singleton: true,
    });

    // Background processing services built on the @vepr/core JobQueue.
    this.container.register({
      token: AUTH_NOTIFICATION_STORE,
      useFactory: async () => {
        const cipher =
          await this.container.resolve<ISecretCipher>(SECRET_CIPHER);
        return new AuthNotificationStore(cipher, resolved.notifications.locale);
      },
      singleton: true,
    });

    this.container.register({
      token: AUTH_OUTBOX_SERVICE,
      useFactory: async () => {
        const queue = this.container.has(JOB_QUEUE)
          ? await this.container.resolve<IJobQueue>(JOB_QUEUE)
          : undefined;
        return new AuthOutboxService(queue, resolved.background);
      },
      singleton: true,
    });

    this.container.register({
      token: AUTH_NOTIFICATION_DISPATCHER,
      useFactory: async () => {
        const store = await this.container.resolve<AuthNotificationStore>(
          AUTH_NOTIFICATION_STORE,
        );
        const outbox =
          await this.container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE);
        return new AuthNotificationDispatcher(store, outbox, resolved);
      },
      singleton: true,
    });

    this.container.register({
      token: AUTH_MAINTENANCE_SERVICE,
      useFactory: async () => {
        const outbox =
          await this.container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE);
        const store = await this.container.resolve<AuthNotificationStore>(
          AUTH_NOTIFICATION_STORE,
        );
        return new AuthMaintenanceService(outbox, store, resolved);
      },
      singleton: true,
    });

    this.container.register({
      token: AUTH_MAINTENANCE_SCHEDULER,
      useFactory: async () => {
        const maintenance =
          await this.container.resolve<AuthMaintenanceService>(
            AUTH_MAINTENANCE_SERVICE,
          );
        const outbox =
          await this.container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE);
        return new AuthMaintenanceScheduler(maintenance, outbox, resolved);
      },
      singleton: true,
    });

    if (!this.container.has(AUTH_NOTIFICATION_SERVICE)) {
      this.container.register({
        token: AUTH_NOTIFICATION_SERVICE,
        useFactory: async () => {
          const mailerToken = Symbol.for("vepr:communication:mailer");
          let queuePort:
            | {
                enqueue: (kind: any, input: any) => Promise<string | null>;
              }
            | undefined;
          if (resolved.background.enabled && resolved.notifications.enabled) {
            const dispatcher =
              await this.container.resolve<AuthNotificationDispatcher>(
                AUTH_NOTIFICATION_DISPATCHER,
              );
            queuePort = {
              enqueue: (kind, input) => dispatcher.enqueue(kind, input),
            };
          }
          return new DefaultAuthNotificationService(
            () =>
              this.container.has(mailerToken)
                ? this.container.resolve<IMailerLike>(mailerToken)
                : undefined,
            () =>
              this.container.has(EVENT_BUS)
                ? this.container.resolve(EVENT_BUS)
                : undefined,
            {
              queue: queuePort,
              templates: resolved.notifications.templates,
              locale: resolved.notifications.locale,
            },
          );
        },
        singleton: true,
      });
    }

    // Services
    this.container.register({
      token: UserService,
      useFactory: async () => {
        const [users, hasher, tokens, cipher, notifier, identities] =
          await Promise.all([
            this.container.resolve<any>(USER_REPOSITORY),
            this.container.has(PASSWORD_HASHER)
              ? this.container.resolve<IPasswordHasher>(PASSWORD_HASHER)
              : Promise.resolve(undefined),
            this.container.resolve<ITokenGenerator>(TOKEN_GENERATOR),
            this.container.resolve<ISecretCipher>(SECRET_CIPHER),
            this.container.has(AUTH_NOTIFICATION_SERVICE)
              ? this.container.resolve<IAuthNotificationService>(
                  AUTH_NOTIFICATION_SERVICE,
                )
              : Promise.resolve(undefined),
            this.container.has(IDENTITY_MANAGER)
              ? this.container.resolve<IdentityManager>(IDENTITY_MANAGER)
              : Promise.resolve(undefined),
          ]);
        return new UserService(
          users,
          hasher,
          tokens,
          cipher,
          notifier,
          identities,
        );
      },
      singleton: true,
    });

    this.container.register({
      token: SessionService,
      useClass: SessionService,
      singleton: true,
    });

    this.container.register({
      token: PasswordResetService,
      useFactory: async () => {
        const [sessions, tokens, cookieStore, cache, notifier] =
          await Promise.all([
            this.container.resolve<IPasswordResetRepository>(
              PASSWORD_RESET_REPOSITORY,
            ),
            this.container.resolve<ITokenGenerator>(TOKEN_GENERATOR),
            this.container.resolve<ICookieStore>(COOKIE_STORE),
            this.container.has(CACHE_PROVIDER)
              ? this.container.resolve<ICacheProvider>(CACHE_PROVIDER)
              : Promise.resolve(undefined),
            this.container.has(AUTH_NOTIFICATION_SERVICE)
              ? this.container.resolve<IAuthNotificationService>(
                  AUTH_NOTIFICATION_SERVICE,
                )
              : Promise.resolve(undefined),
          ]);
        return new PasswordResetService(
          sessions,
          tokens,
          cookieStore,
          cache,
          notifier,
          {
            enabled:
              resolved.credentials.enabled &&
              resolved.credentials.passwordReset,
          },
        );
      },
      singleton: true,
    });

    this.container.register({
      token: EmailVerificationService,
      useFactory: async () => {
        const [verifications, tokens, cookieStore, sessions, notifier] =
          await Promise.all([
            this.container.resolve<any>(EMAIL_VERIFICATION_REPOSITORY),
            this.container.resolve<ITokenGenerator>(TOKEN_GENERATOR),
            this.container.resolve<ICookieStore>(COOKIE_STORE),
            this.container.resolve<SessionService>(SessionService),
            this.container.has(AUTH_NOTIFICATION_SERVICE)
              ? this.container.resolve<IAuthNotificationService>(
                  AUTH_NOTIFICATION_SERVICE,
                )
              : Promise.resolve(undefined),
          ]);
        return new EmailVerificationService(
          verifications,
          tokens,
          cookieStore,
          sessions,
          notifier,
          {
            enabled:
              resolved.credentials.enabled &&
              resolved.credentials.emailVerification,
          },
        );
      },
      singleton: true,
    });

    this.container.register({
      token: AuthService,
      useFactory: async () => {
        const [
          userService,
          sessionService,
          emailVerificationService,
          hasher,
          cache,
          identities,
          outbox,
        ] = await Promise.all([
          this.container.resolve<UserService>(UserService),
          this.container.resolve<SessionService>(SessionService),
          this.container.has(EmailVerificationService)
            ? this.container.resolve<EmailVerificationService>(
                EmailVerificationService,
              )
            : Promise.resolve(undefined),
          resolved.credentials.enabled
            ? this.container.resolve<IPasswordHasher>(PASSWORD_HASHER)
            : Promise.resolve(undefined),
          this.container.has(CACHE_PROVIDER)
            ? this.container.resolve<ICacheProvider>(CACHE_PROVIDER)
            : Promise.resolve(undefined),
          this.container.has(IDENTITY_MANAGER)
            ? this.container.resolve<IdentityManager>(IDENTITY_MANAGER)
            : Promise.resolve(undefined),
          this.container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE),
        ]);
        return new AuthService(
          userService,
          sessionService,
          emailVerificationService,
          hasher,
          cache,
          {
            credentialsEnabled: resolved.credentials.enabled,
            registrationEnabled: resolved.credentials.registration,
            emailVerificationEnabled: resolved.credentials.emailVerification,
          },
          identities,
          outbox,
        );
      },
      singleton: true,
    });

    this.jobHandlerRegistration = this.registerJobHandlers().catch(
      (error: any) => {
        console.error(
          "[vepr:auth] Failed to register job handlers during register():",
          error?.message || error,
        );
      },
    );
  }

  private async registerJobHandlers(): Promise<void> {
    if (!this.container.has(JOB_QUEUE)) return;
    const resolved = this.getResolvedConfig();
    if (!resolved.background.enabled) return;
    const queue = await this.container.resolve<IJobQueue>(JOB_QUEUE);
    registerAuthJobHandlers(queue, {
      container: this.container,
      config: resolved,
    });
  }

  private async buildStrategyContext(
    resolved: ResolvedAuthConfig,
  ): Promise<AuthStrategyContext> {
    const [
      users,
      sessions,
      identities,
      tokens,
      cipher,
      auth,
      notifications,
      passwordReset,
      emailVerification,
      hasher,
      cache,
      oauthStates,
    ] = await Promise.all([
      this.container.resolve<UserService>(UserService),
      this.container.resolve<SessionService>(SessionService),
      this.container.resolve<IdentityManager>(IDENTITY_MANAGER),
      this.container.resolve<ITokenGenerator>(TOKEN_GENERATOR),
      this.container.resolve<ISecretCipher>(SECRET_CIPHER),
      this.container.resolve<AuthService>(AuthService),
      this.container.has(AUTH_NOTIFICATION_SERVICE)
        ? this.container.resolve<IAuthNotificationService>(
            AUTH_NOTIFICATION_SERVICE,
          )
        : Promise.resolve(undefined),
      this.container.resolve<PasswordResetService>(PasswordResetService),
      this.container.resolve<EmailVerificationService>(
        EmailVerificationService,
      ),
      this.container.has(PASSWORD_HASHER)
        ? this.container.resolve<IPasswordHasher>(PASSWORD_HASHER)
        : Promise.resolve(undefined),
      this.container.has(CACHE_PROVIDER)
        ? this.container.resolve<ICacheProvider>(CACHE_PROVIDER)
        : Promise.resolve(undefined),
      this.container.resolve<IOAuthStateRepository>(OAUTH_STATE_REPOSITORY),
    ]);

    return {
      container: this.container,
      config: resolved,
      strategyConfig: {},
      services: {
        users,
        sessions,
        identities,
        tokens,
        cipher,
        hasher,
        notifications,
        passwordReset,
        emailVerification,
        auth,
        cache,
        oauthStates,
      },
    };
  }

  async boot(): Promise<void> {
    const resolved = this.getResolvedConfig();
    const isCli = process.env.VEPR_CLI === "1";

    // 1. Database migrations (when enabled and database is connected)
    const shouldMigrate = this.config?.autoMigrate ?? true;
    if (!isCli && shouldMigrate && isDatabaseInitialized()) {
      try {
        await runAuthMigrations();
      } catch (error: any) {
        console.error(
          "[vepr:auth]",
          "Failed to run auth database migrations during boot:",
          error.message,
        );
      }
    }

    // 2. Auto-bootstrap setup state
    if (!isCli) {
      try {
        await isSystemInstalled();
      } catch {}
    }

    // 3. Resolve domain services and bind singleton auth context
    const user = await this.container.resolve<UserService>(UserService);
    const session =
      await this.container.resolve<SessionService>(SessionService);
    const passwordReset =
      await this.container.resolve<PasswordResetService>(PasswordResetService);
    const emailVerification =
      await this.container.resolve<EmailVerificationService>(
        EmailVerificationService,
      );
    const auth = await this.container.resolve<AuthService>(AuthService);
    const identities =
      await this.container.resolve<IdentityManager>(IDENTITY_MANAGER);
    const passwordHasher = this.container.has(PASSWORD_HASHER)
      ? await this.container.resolve<IPasswordHasher>(PASSWORD_HASHER)
      : undefined;

    bindAuthContext({
      user,
      session,
      passwordReset,
      emailVerification,
      auth,
      passwordHasher,
      routes: resolved.routes,
      identities,
      strategies: authStrategyRegistry,
      config: resolved,
    });

    // 4. Register and initialize authentication strategies
    await authStrategyRegistry.replace(
      new CredentialsStrategy(resolved.credentials),
      { enabled: resolved.credentials.enabled },
    );
    await authStrategyRegistry.replace(new OAuthStrategy(resolved.oauth), {
      enabled: resolved.oauth.enabled,
    });

    const strategyContext = await this.buildStrategyContext(resolved);
    await authStrategyRegistry.initialize(strategyContext, {
      isEnabled: (id) => {
        if (id === "credentials") return resolved.credentials.enabled;
        if (id === "oauth") return resolved.oauth.enabled;
        const custom = resolved.strategies[id];
        return custom?.enabled !== false;
      },
      getStrategyConfig: (id) => {
        if (id === "credentials") {
          return resolved.credentials as unknown as Record<string, any>;
        }
        if (id === "oauth") {
          return resolved.oauth as unknown as Record<string, any>;
        }
        return resolved.strategies[id] ?? {};
      },
    });

    // 5. Background processing: handlers, event subscriptions, outbox
    // recovery and the maintenance schedule. Failures are logged so auth
    // remains usable without background processing.
    try {
      if (this.jobHandlerRegistration) {
        await this.jobHandlerRegistration;
      }
      await this.registerJobHandlers();
    } catch (error: any) {
      console.error(
        "[vepr:auth] Failed to register job handlers during boot:",
        error?.message || error,
      );
    }

    if (resolved.background.enabled) {
      try {
        const eventBus: IEventBus = this.container.has(EVENT_BUS)
          ? await this.container.resolve<IEventBus>(EVENT_BUS)
          : globalEventBus;
        const dispatcher =
          await this.container.resolve<AuthNotificationDispatcher>(
            AUTH_NOTIFICATION_DISPATCHER,
          );
        this.notificationSubscriber = new AuthNotificationEventSubscriber(
          dispatcher,
          user,
          resolved,
        );
        this.notificationSubscriber.subscribe(eventBus);

        const outbox =
          await this.container.resolve<AuthOutboxService>(AUTH_OUTBOX_SERVICE);
        await outbox.flushPending();

        const scheduler =
          await this.container.resolve<AuthMaintenanceScheduler>(
            AUTH_MAINTENANCE_SCHEDULER,
          );
        await scheduler.start();
      } catch (error: any) {
        console.error(
          "[vepr:auth] Failed to initialize background processing:",
          error?.message || error,
        );
      }
    }

    // 6. Register route rewrites if RouterService is available
    if (this.container.has(ROUTER_SERVICE)) {
      const router = await this.container.resolve<any>(ROUTER_SERVICE);
      const routes = resolved.routes;

      const addRewrite = (from: string, to: string) => {
        if (typeof router.addRewrite === "function") {
          router.addRewrite(from, to);
        } else if (typeof router.registerRewrite === "function") {
          router.registerRewrite(from, to);
        }
      };

      if (routes.signIn !== DEFAULT_AUTH_ROUTES.signIn) {
        addRewrite(routes.signIn, DEFAULT_AUTH_ROUTES.signIn);
      }
      if (routes.signUp !== DEFAULT_AUTH_ROUTES.signUp) {
        addRewrite(routes.signUp, DEFAULT_AUTH_ROUTES.signUp);
      }
      if (routes.forgotPassword !== DEFAULT_AUTH_ROUTES.forgotPassword) {
        addRewrite(routes.forgotPassword, DEFAULT_AUTH_ROUTES.forgotPassword);
      }
      if (routes.resetPassword !== DEFAULT_AUTH_ROUTES.resetPassword) {
        addRewrite(routes.resetPassword, DEFAULT_AUTH_ROUTES.resetPassword);
      }
      if (routes.verifyEmail !== DEFAULT_AUTH_ROUTES.verifyEmail) {
        addRewrite(routes.verifyEmail, DEFAULT_AUTH_ROUTES.verifyEmail);
      }
    }
  }

  async shutdown(): Promise<void> {
    this.notificationSubscriber?.unsubscribe();
    this.notificationSubscriber = undefined;
    await authStrategyRegistry.disposeAll();
  }
}
