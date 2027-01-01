import type { Container, ICacheProvider } from "@vepr/core";
import type { AuthService } from "../auth.service.js";
import type {
  IPasswordHasher,
  ISecretCipher,
  ITokenGenerator,
} from "../crypto/contracts.js";
import type { AuthIdentity } from "../identity/contracts.js";
import type { IdentityManager } from "../identity/identity.manager.js";
import type { IAuthNotificationService } from "../notifications/contracts.js";
import type { PasswordResetService } from "../password-reset/password-reset.service.js";
import type { SessionService } from "../sessions/session.service.js";
import type { UserService } from "../users/user.service.js";
import type { EmailVerificationService } from "../verification/verification.service.js";
import type { ResolvedAuthConfig } from "./config.js";
import type { IOAuthStateRepository } from "./oauth/state.repository.js";

export type AuthStrategyId = string;

export interface AuthStrategyCapabilities {
  [capability: string]: boolean | string[] | undefined;
}

export interface AuthStrategyServices {
  users: UserService;
  sessions: SessionService;
  identities: IdentityManager;
  tokens: ITokenGenerator;
  cipher: ISecretCipher;
  hasher?: IPasswordHasher;
  notifications?: IAuthNotificationService;
  passwordReset?: PasswordResetService;
  emailVerification?: EmailVerificationService;
  auth?: AuthService;
  cache?: ICacheProvider;
  oauthStates?: IOAuthStateRepository;
}

export interface AuthStrategyContext {
  container: Container;
  config: ResolvedAuthConfig;
  strategyConfig: Record<string, any>;
  services: AuthStrategyServices;
}

export interface AuthStrategy {
  readonly id: AuthStrategyId;
  readonly type: string;
  readonly capabilities: AuthStrategyCapabilities;
  initialize(context: AuthStrategyContext): Promise<void>;
  dispose?(): Promise<void>;
}

export interface AuthIdentityResult {
  identity: AuthIdentity;
  isNewUser: boolean;
}
