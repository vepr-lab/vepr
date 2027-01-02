"use server";

import { getCurrentSession } from "@vepr/auth";
import { rbacContext } from "@vepr/rbac";
import { bootstrap } from "@/lib/vepr";

export interface RbacActionState {
  error?: string;
  success?: string;
}

export async function assignRoleAction(
  _prevState: RbacActionState,
  formData: FormData,
): Promise<RbacActionState> {
  try {
    await bootstrap();
    const { user } = await getCurrentSession();
    if (!user) return { error: "You must be signed in." };
    const roleId = String(formData.get("roleId") ?? "");
    const rbac = rbacContext().rbac;
    await rbac.assignRoleToUser(user.id, roleId);
    return { success: "Role assigned." };
  } catch (err: any) {
    return { error: err?.message || "Failed to assign role." };
  }
}
