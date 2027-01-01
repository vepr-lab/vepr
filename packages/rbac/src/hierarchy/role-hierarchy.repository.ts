import { getKnex } from "@vepr/orm";

export interface IRoleHierarchyRepository {
  addEdge(parentRoleId: string, childRoleId: string): Promise<void>;
  removeEdge(parentRoleId: string, childRoleId: string): Promise<void>;
  getParents(roleId: string): Promise<string[]>;
  getChildren(roleId: string): Promise<string[]>;
  getAllEdges(): Promise<{ parent: string; child: string }[]>;
}

export const ROLE_HIERARCHY_REPOSITORY = Symbol.for(
  "vepr:rbac:role-hierarchy-repository",
);

export class ActiveRecordRoleHierarchyRepository
  implements IRoleHierarchyRepository
{
  async addEdge(parentRoleId: string, childRoleId: string): Promise<void> {
    const knex = getKnex();
    await knex("role_hierarchy")
      .insert({ parent_role_id: parentRoleId, child_role_id: childRoleId })
      .onConflict(["parent_role_id", "child_role_id"])
      .ignore();
  }
  async removeEdge(parentRoleId: string, childRoleId: string): Promise<void> {
    const knex = getKnex();
    await knex("role_hierarchy")
      .where({ parent_role_id: parentRoleId, child_role_id: childRoleId })
      .delete();
  }
  async getParents(roleId: string): Promise<string[]> {
    const knex = getKnex();
    const rows = await knex("role_hierarchy")
      .where({ child_role_id: roleId })
      .select("parent_role_id");
    return rows.map((r: any) => r.parent_role_id);
  }
  async getChildren(roleId: string): Promise<string[]> {
    const knex = getKnex();
    const rows = await knex("role_hierarchy")
      .where({ parent_role_id: roleId })
      .select("child_role_id");
    return rows.map((r: any) => r.child_role_id);
  }
  async getAllEdges(): Promise<{ parent: string; child: string }[]> {
    const knex = getKnex();
    const rows = await knex("role_hierarchy").select(
      "parent_role_id",
      "child_role_id",
    );
    return rows.map((r: any) => ({
      parent: r.parent_role_id,
      child: r.child_role_id,
    }));
  }
}
