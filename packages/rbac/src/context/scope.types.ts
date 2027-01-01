export interface ScopeRef {
  type: string;
  id: string;
}

export const SCOPE_TYPES = {
  ORGANIZATION: "organization",
  PROJECT: "project",
  TEAM: "team",
  RESOURCE: "resource",
} as const;
