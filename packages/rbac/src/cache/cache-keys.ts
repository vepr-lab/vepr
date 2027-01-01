export interface CacheKeyInput {
  tenantId?: string;
  scopeType?: string;
  scopeId?: string;
  subjectType: string;
  subjectId: string;
  permission: string;
  version: number;
}

export function buildAuthzCacheKey(input: CacheKeyInput): string {
  return `rbac:authz:v${input.version}:${input.tenantId ?? "global"}:${input.scopeType ?? "none"}:${input.scopeId ?? "none"}:${input.subjectType}:${input.subjectId}:${input.permission}`;
}

let revision = 1;
export function getCacheRevision(): number {
  return revision;
}
export function bumpCacheRevision(): number {
  revision += 1;
  return revision;
}
