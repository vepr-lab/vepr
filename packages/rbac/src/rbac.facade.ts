import { app } from "@vepr/core";
import type { AuthorizationDecision } from "./authorization/authorization.types.js";
import type { ResolutionContext } from "./context/resolution-context.js";
import { isRbacContextBound, rbacContext } from "./context.js";
import type { PermissionInput } from "./permissions/permission.types.js";
import {
  registerPolicy,
  unregisterPolicy,
} from "./policies/policy.registry.js";
import type { Policy } from "./policies/policy.types.js";
import { RbacService } from "./rbac.service.js";
import {
  registerSubjectRelationProvider,
  unregisterSubjectRelationProvider,
} from "./relationships/subject-relation.registry.js";
import type { SubjectRelationProvider } from "./relationships/subject-relation.types.js";
import type { SubjectRef } from "./subjects/subject.types.js";

async function resolveRbacService(): Promise<RbacService> {
  if (isRbacContextBound()) {
    return rbacContext().rbac;
  }
  const g = globalThis as any;
  if (g.__VEPR_BOOTSTRAPPING_PROMISE__) {
    try {
      await g.__VEPR_BOOTSTRAPPING_PROMISE__;
    } catch {}
    if (isRbacContextBound()) {
      return rbacContext().rbac;
    }
  }
  return await app(RbacService);
}

// --- Roles ---
export async function getRoles() {
  const service = await resolveRbacService();
  return service.getRoles();
}
export async function getRoleById(roleId: string) {
  const service = await resolveRbacService();
  return service.getRoleById(roleId);
}
export async function createRole(name: string, description?: string) {
  const service = await resolveRbacService();
  return service.createRole(name, description);
}
export async function deleteRole(roleId: string): Promise<void> {
  const service = await resolveRbacService();
  return service.deleteRole(roleId);
}

// --- Permissions ---
export async function getPermissions() {
  const service = await resolveRbacService();
  return service.getPermissions();
}
export async function getPermissionById(permissionId: string) {
  const service = await resolveRbacService();
  return service.getPermissionById(permissionId);
}
export async function createPermission(name: string, description?: string) {
  const service = await resolveRbacService();
  return service.createPermission(name, description);
}
export async function deletePermission(permissionId: string): Promise<void> {
  const service = await resolveRbacService();
  return service.deletePermission(permissionId);
}

// --- Mappings ---
export async function getRolePermissions(roleId: string) {
  const service = await resolveRbacService();
  return service.getRolePermissions(roleId);
}
export async function assignPermissionToRole(
  roleId: string,
  permissionId: string,
): Promise<void> {
  const service = await resolveRbacService();
  return service.assignPermissionToRole(roleId, permissionId);
}
export async function revokePermissionFromRole(
  roleId: string,
  permissionId: string,
): Promise<void> {
  const service = await resolveRbacService();
  return service.revokePermissionFromRole(roleId, permissionId);
}

// --- User Assignment (legacy) ---
export async function assignRoleToUser(
  userId: string,
  roleId: string,
): Promise<void> {
  const service = await resolveRbacService();
  return service.assignRoleToUser(userId, roleId);
}
export async function revokeRoleFromUser(
  userId: string,
  roleId: string,
): Promise<void> {
  const service = await resolveRbacService();
  return service.revokeRoleFromUser(userId, roleId);
}
export async function assignPermissionToUser(
  userId: string,
  permissionId: string,
): Promise<void> {
  const service = await resolveRbacService();
  return service.assignPermissionToUser(userId, permissionId);
}
export async function revokePermissionFromUser(
  userId: string,
  permissionId: string,
): Promise<void> {
  const service = await resolveRbacService();
  return service.revokePermissionFromUser(userId, permissionId);
}
export async function assignDefaultRole(
  userId: string,
  roleName?: string,
): Promise<void> {
  const service = await resolveRbacService();
  return service.assignDefaultRole(userId, roleName);
}
export async function getUserRbacData(userId: string) {
  const service = await resolveRbacService();
  return service.getUserRbacData(userId);
}

// --- Authorization ---
export async function can(
  subject: SubjectRef,
  permission: PermissionInput,
  ctx?: ResolutionContext,
): Promise<boolean> {
  const service = await resolveRbacService();
  return service.can(subject, permission, ctx);
}
export async function cannot(
  subject: SubjectRef,
  permission: PermissionInput,
  ctx?: ResolutionContext,
): Promise<boolean> {
  const service = await resolveRbacService();
  return service.cannot(subject, permission, ctx);
}
export async function authorize(
  subject: SubjectRef,
  permission: PermissionInput,
  ctx?: ResolutionContext,
): Promise<AuthorizationDecision> {
  const service = await resolveRbacService();
  return service.authorize(subject, permission, ctx);
}
export async function explain(
  subject: SubjectRef,
  permission: PermissionInput,
  ctx?: ResolutionContext,
): Promise<AuthorizationDecision> {
  const service = await resolveRbacService();
  return service.explain(subject, permission, ctx);
}

// --- Policy registration (global, not service-bound) ---
export function registerRbacPolicy(policy: Policy): void {
  registerPolicy(policy);
}
export function unregisterRbacPolicy(id: string): boolean {
  return unregisterPolicy(id);
}

// --- Subject relation registration ---
export function registerSubjectRelation(
  provider: SubjectRelationProvider,
): void {
  registerSubjectRelationProvider(provider);
}
export function unregisterSubjectRelation(id: string): boolean {
  return unregisterSubjectRelationProvider(id);
}
