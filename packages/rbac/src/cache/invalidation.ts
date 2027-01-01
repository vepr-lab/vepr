import { bumpCacheRevision } from "./cache-keys.js";

export function invalidateRbacCache(): void {
  bumpCacheRevision();
}
