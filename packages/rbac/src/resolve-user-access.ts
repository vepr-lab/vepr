import {
  resolveUserRbacData,
  toAugmentedRbacIdentity,
} from "./access-policy.js";
import type { AugmentedRbacIdentity, UserRbacData } from "./entities.js";
import type { IRoleRepository } from "./roles/role.repository.js";

export async function getUserRbacDataUseCase(
  roles: IRoleRepository,
  userId: string,
): Promise<UserRbacData> {
  const access = await roles.loadUserAccess(userId);
  return resolveUserRbacData(access);
}

export async function augmentUserIdentityUseCase(
  roles: IRoleRepository,
  user: { id?: string },
): Promise<AugmentedRbacIdentity> {
  const userId = user?.id;
  if (!userId) {
    return { roles: [], permissions: [] };
  }

  try {
    const access = await roles.loadUserAccess(userId);
    return toAugmentedRbacIdentity(access);
  } catch (error) {
    console.error("[vepr:rbac] Failed to augment user:", error);
    return { roles: [], permissions: [] };
  }
}
