export interface SubjectRef {
  id: string;
  type: string;
}

export function subject(id: string, type: string = "user"): SubjectRef {
  return { id, type };
}

export const SUBJECT_TYPES = {
  USER: "user",
  TEAM: "team",
  GROUP: "group",
  ORGANIZATION: "organization",
  SERVICE: "service",
  APPLICATION: "application",
} as const;
