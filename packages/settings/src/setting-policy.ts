/**
 * Pure domain helper: computes the cache key for a setting key.
 */
export function settingCacheKey(key: string): string {
  return `settings:${key}`;
}
