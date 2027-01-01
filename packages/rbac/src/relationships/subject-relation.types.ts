import type { ResolutionContext } from "../context/resolution-context.js";
import type { SubjectRef } from "../subjects/subject.types.js";

export interface SubjectRelationProvider {
  readonly id: string;
  getParents(
    subject: SubjectRef,
    ctx: ResolutionContext,
  ): Promise<SubjectRef[]>;
}

export interface SubjectRelationTraversalResult {
  subjects: SubjectRef[];
  visited: Set<string>;
}
