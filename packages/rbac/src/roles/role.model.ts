import { Model } from "@vepr/orm";
import { Permission } from "../permissions/permission.model.js";

export interface RoleAttributes {
  id: string;
  name: string;
  description?: string | null;
}

export class Role extends Model<RoleAttributes> {
  static override table = "roles";
  static override timestamps = false;

  /**
   * Permissions granted to this role.
   */
  permissions() {
    return this.belongsToMany(
      Permission,
      "roles_to_permissions",
      "role_id",
      "permission_id",
      "id",
      "id",
    );
  }
}
