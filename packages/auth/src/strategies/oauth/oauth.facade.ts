import { AppError } from "@vepr/core";
import { getAuthStrategyRegistry } from "../registry.js";
import type {
  OAuthBeginInput,
  OAuthBeginResult,
  OAuthCallbackInput,
  OAuthCallbackResult,
  OAuthStrategy,
  OAuthUnlinkInput,
} from "./oauth.strategy.js";

function resolveOAuthStrategy(): OAuthStrategy {
  const registry = getAuthStrategyRegistry();
  const strategy = registry.get<OAuthStrategy>("oauth");
  if (!strategy) {
    throw AppError.BadRequest("OAuth strategy is not registered");
  }
  return strategy;
}

export async function beginOAuthLogin(
  input: OAuthBeginInput,
): Promise<OAuthBeginResult> {
  return await resolveOAuthStrategy().begin(input);
}

export async function handleOAuthCallback(
  input: OAuthCallbackInput,
): Promise<OAuthCallbackResult> {
  return await resolveOAuthStrategy().callback(input);
}

export async function linkOAuthIdentity(
  input: OAuthBeginInput & { userId: string },
): Promise<OAuthBeginResult> {
  return await resolveOAuthStrategy().linkIdentity(input);
}

export async function unlinkOAuthIdentity(
  input: OAuthUnlinkInput,
): Promise<void> {
  return await resolveOAuthStrategy().unlinkIdentity(input);
}
