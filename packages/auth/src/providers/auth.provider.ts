import {
  CACHE_PROVIDER,
  COOKIE_STORE,
  ConfigService,
  Container,
  container as defaultContainer,
  EVENT_BUS,
  type ICacheProvider,
  type ICookieStore,
  ServiceProvider,
} from "@vepr/core";
import { isDatabaseInitialized } from "@vepr/orm";
import { AuthService } from "../auth.service.js";
import {
  AesSecretCipher,
  BcryptPasswordHasher,
  type IPasswordHasher,
  type ITokenGenerator,
  OsloTokenGenerator,
  PASSWORD_HASHER,
  SECRET_CIPHER,
  TOKEN_GENERATOR,
} from "../crypto/index.js";
import {
  type AuthConfig,
  type AuthRoutesConfig,
  DEFAULT_AUTH_ROUTES,
} from "../entities.js";
import { bindAuthContext } from "../extensibility/index.js";
import { runAuthMigrations } from "../migrations/index.js";
import {
  AUTH_NOTIFICATION_SERVICE,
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

  constructor(container?: Container, config?: AuthConfig) {
    super(container ?? defaultContainer);
    this.config = config;
  }

  private resolveRoutes(): AuthRoutesConfig {
    return {
      ...DEFAULT_AUTH_ROUTES,
      ...this.config?.routes,
    };
  }

  register(): void {
    const routes = this.resolveRoutes();
    this.container.register({
      token: AUTH_ROUTES,
      useValue: routes,
    });

    // Cryptographic ports -> concrete adapters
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
        const minLength = minLengthRaw ? parseInt(minLengthRaw, 10) : undefined;
        return new BcryptPasswordHasher(rounds, minLength);
      },
      inject: [Container],
      singleton: true,
    });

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

    if (!this.container.has(AUTH_NOTIFICATION_SERVICE)) {
      this.container.register({
        token: AUTH_NOTIFICATION_SERVICE,
        useFactory: () => {
          const mailerToken = Symbol.for("vepr:communication:mailer");
          return new DefaultAuthNotificationService(
            () =>
              this.container.has(mailerToken)
                ? this.container.resolve<IMailerLike>(mailerToken)
                : undefined,
            () =>
              this.container.has(EVENT_BUS)
                ? this.container.resolve(EVENT_BUS)
                : undefined,
          );
        },
        singleton: true,
      });
    }

    // Services
    this.container.register({
      token: UserService,
      useClass: UserService,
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
        );
      },
      singleton: true,
    });

    this.container.register({
      token: EmailVerificationService,
      useClass: EmailVerificationService,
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
        ] = await Promise.all([
          this.container.resolve<UserService>(UserService),
          this.container.resolve<SessionService>(SessionService),
          this.container.resolve<EmailVerificationService>(
            EmailVerificationService,
          ),
          this.container.resolve<IPasswordHasher>(PASSWORD_HASHER),
          this.container.has(CACHE_PROVIDER)
            ? this.container.resolve<ICacheProvider>(CACHE_PROVIDER)
            : Promise.resolve(undefined),
        ]);
        return new AuthService(
          userService,
          sessionService,
          emailVerificationService,
          hasher,
          cache,
        );
      },
      singleton: true,
    });
  }

  async boot(): Promise<void> {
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
    const passwordHasher =
      await this.container.resolve<IPasswordHasher>(PASSWORD_HASHER);

    bindAuthContext({
      user,
      session,
      passwordReset,
      emailVerification,
      auth,
      passwordHasher,
      routes: this.resolveRoutes(),
    });

    // 4. Register route rewrites if RouterService is available
    if (this.container.has(ROUTER_SERVICE)) {
      const router = await this.container.resolve<any>(ROUTER_SERVICE);
      const routes = this.resolveRoutes();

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
}
