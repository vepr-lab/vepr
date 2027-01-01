export const RBAC_EVENTS = {
  ROLE_CREATED: "system:rbac:role.created",
  ROLE_UPDATED: "system:rbac:role.updated",
  ROLE_DELETED: "system:rbac:role.deleted",
  PERMISSION_CREATED: "system:rbac:permission.created",
  PERMISSION_DELETED: "system:rbac:permission.deleted",
  ASSIGNMENT_CREATED: "system:rbac:assignment.created",
  ASSIGNMENT_REVOKED: "system:rbac:assignment.revoked",
  HIERARCHY_CHANGED: "system:rbac:hierarchy.changed",
  SUBJECT_RELATIONS_CHANGED: "system:rbac:subject-relations.changed",
  POLICY_REGISTERED: "system:rbac:policy.registered",
} as const;
