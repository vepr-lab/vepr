import {
  CACHE_PROVIDER,
  type ICacheProvider,
  Inject,
  Injectable,
} from "@vepr/core";
import {
  getSettingUseCase,
  hasSettingUseCase,
  listSettingsUseCase,
} from "./get-setting.js";
import {
  clearSettingsUseCase,
  removeSettingUseCase,
  setSettingUseCase,
} from "./manage-settings.js";
import {
  type ISettingsRepository,
  type ISettingsService,
  SETTINGS_REPOSITORY,
} from "./settings.repository.js";

/**
 * Application service for reading and writing settings.
 *
 * It depends exclusively on ports (ICacheProvider, ISettingsRepository)
 * that are injected through the constructor.
 */
@Injectable()
export class SettingsService implements ISettingsService {
  constructor(
    @Inject(CACHE_PROVIDER) private cache: ICacheProvider,
    @Inject(SETTINGS_REPOSITORY) private repository: ISettingsRepository,
  ) {}

  public async get<T>(
    key: string,
    defaultValue: T | null = null,
  ): Promise<T | null> {
    return getSettingUseCase(this.cache, this.repository, key, defaultValue);
  }

  public async has(key: string): Promise<boolean> {
    return hasSettingUseCase(this.cache, this.repository, key);
  }

  public async set(key: string, value: unknown): Promise<void> {
    return setSettingUseCase(this.cache, this.repository, key, value);
  }

  public async remove(key: string): Promise<void> {
    return removeSettingUseCase(this.cache, this.repository, key);
  }

  public async clear(): Promise<void> {
    return clearSettingsUseCase(this.cache, this.repository);
  }

  public async all(): Promise<Record<string, unknown>> {
    return listSettingsUseCase(this.repository);
  }
}
