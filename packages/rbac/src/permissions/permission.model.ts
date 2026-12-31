import { Model } from "@vepr/orm";
import { Role } from "../roles/role.model.js";

export interface PermissionAttributes {
  id: string;
  name: string;
  description?: string | null;
}

export class Permission extends Model<PermissionAttributes> {
  static override table = "permissions";
  static override timestamps = false;

  /**
   * Roles that have this permission.
   */
  roles() {
    return this.belongsToMany(
      Role,
      "roles_to_permissions",
      "permission_id",
      "role_id",
      "id",
      "id",
    );
  }
}
