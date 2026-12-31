import type { ICacheProvider } from "@vepr/core";
import { settingCacheKey } from "./setting-policy.js";
import type { ISettingsRepository } from "./settings.repository.js";

export async function getSettingUseCase<T>(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
  defaultValue: T | null = null,
): Promise<T | null> {
  const cacheKey = settingCacheKey(key);
  const cached = await cache.get<T>(cacheKey);
  if (cached !== null) return cached;

  const value = await repository.get<T>(key);
  if (value !== null) {
    await cache.set(cacheKey, value);
    return value;
  }
  return defaultValue;
}

export async function hasSettingUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
): Promise<boolean> {
  return (await getSettingUseCase(cache, repository, key)) !== null;
}

export async function listSettingsUseCase(
  repository: ISettingsRepository,
): Promise<Record<string, unknown>> {
  if (repository.all) {
    return repository.all();
  }
  return {};
}
