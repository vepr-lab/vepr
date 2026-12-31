import type { ICacheProvider } from "@vepr/core";
import { settingCacheKey } from "./setting-policy.js";
import type { ISettingsRepository } from "./settings.repository.js";

export async function setSettingUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
  value: unknown,
): Promise<void> {
  await repository.set(key, value);
  await cache.set(settingCacheKey(key), value);
}

export async function removeSettingUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
  key: string,
): Promise<void> {
  await repository.delete(key);
  await cache.delete(settingCacheKey(key));
}

export async function clearSettingsUseCase(
  cache: ICacheProvider,
  repository: ISettingsRepository,
): Promise<void> {
  await repository.clear();
  await cache.clear();
}
