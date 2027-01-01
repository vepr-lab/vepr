import type { IRoleHierarchyRepository } from "./role-hierarchy.repository.js";

export class RoleHierarchyService {
  constructor(private readonly repo: IRoleHierarchyRepository) {}

  async wouldCreateCycle(
    parentRoleId: string,
    childRoleId: string,
  ): Promise<boolean> {
    // Adding edge parent->child (child inherits parent). Cycle if child can reach parent.
    if (parentRoleId === childRoleId) return true;
    // traverse from parent upward? Edges: parent->child means child's parents include parent.
    // To check cycle: starting at child, can we reach parent via parents?
    const reach = async (start: string, target: string): Promise<boolean> => {
      const visited = new Set<string>();
      const q = [start];
      while (q.length) {
        const cur = q.shift();
        if (cur === undefined) break;
        if (cur === target) return true;
        if (visited.has(cur)) continue;
        visited.add(cur);
        const parents = await this.repo.getParents(cur);
        for (const p of parents) q.push(p);
      }
      return false;
    };
    // new edge: child inherits parent. Cycle if parent already inherits child (i.e., child reachable from parent as ancestor)
    return reach(parentRoleId, childRoleId);
  }

  async addEdge(parentRoleId: string, childRoleId: string): Promise<void> {
    if (await this.wouldCreateCycle(parentRoleId, childRoleId)) {
      throw new Error("ROLE_HIERARCHY_CYCLE");
    }
    await this.repo.addEdge(parentRoleId, childRoleId);
  }

  async removeEdge(parentRoleId: string, childRoleId: string): Promise<void> {
    await this.repo.removeEdge(parentRoleId, childRoleId);
  }

  async getAncestors(roleId: string): Promise<Set<string>> {
    const result = new Set<string>();
    const visited = new Set<string>();
    const q = [roleId];
    while (q.length) {
      const cur = q.shift();
      if (cur === undefined) break;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const parents = await this.repo.getParents(cur);
      for (const p of parents) {
        result.add(p);
        q.push(p);
      }
    }
    return result;
  }

  async expandRoles(roleIds: string[]): Promise<Set<string>> {
    const result = new Set<string>(roleIds);
    for (const r of roleIds) {
      const ancestors = await this.getAncestors(r);
      for (const a of ancestors) result.add(a);
    }
    return result;
  }
}
