import type { ResolutionContext } from "../context/resolution-context.js";
import type { SubjectRef } from "../subjects/subject.types.js";
import type { SubjectRelationProvider } from "./subject-relation.types.js";

const providers = new Map<string, SubjectRelationProvider>();

export function registerSubjectRelationProvider(
  provider: SubjectRelationProvider,
): void {
  if (providers.has(provider.id))
    throw new Error(`Provider already registered: ${provider.id}`);
  providers.set(provider.id, provider);
}

export function unregisterSubjectRelationProvider(id: string): boolean {
  return providers.delete(id);
}

export function listSubjectRelationProviders(): SubjectRelationProvider[] {
  return Array.from(providers.values());
}

export async function traverseSubjectRelations(
  start: SubjectRef,
  ctx: ResolutionContext,
): Promise<SubjectRef[]> {
  const result: SubjectRef[] = [start];
  const visited = new Set<string>([`${start.type}:${start.id}`]);
  const queue: SubjectRef[] = [start];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === undefined) break;
    for (const provider of listSubjectRelationProviders()) {
      let parents: SubjectRef[] = [];
      try {
        parents = await provider.getParents(cur, ctx);
      } catch {
        parents = [];
      }
      for (const p of parents) {
        const key = `${p.type}:${p.id}`;
        if (visited.has(key)) continue;
        visited.add(key);
        result.push(p);
        queue.push(p);
      }
    }
  }
  return result;
}
