export interface AuditEntry {
  id: string;
  actorType?: string;
  actorId?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  tenantId?: string;
  scopeType?: string;
  scopeId?: string;
  correlationId?: string;
  payload?: Record<string, unknown>;
  createdAt: Date;
}
