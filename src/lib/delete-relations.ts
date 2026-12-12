import { typedReferenceDetails, typedReferenceSources, type CmsCollection, type CmsDataAdapter, type TypedReferenceUse } from "@three-acts/authoring/cms";

export type DeletePlan = {
  blockers: TypedReferenceUse[];
  groups: string[][];
  cycle: boolean;
};

/** One collection per selection. Delete referring drafts before their targets.
 * Live links and references outside the selection must be resolved explicitly. */
export function orderDeletes(collectionId: string, ids: string[], uses: TypedReferenceUse[]): DeletePlan {
  const remaining = new Set(ids);
  const blockers = uses.filter((use) => use.live || use.collectionId !== collectionId || !remaining.has(use.id));
  if (blockers.length) return { blockers, groups: [], cycle: false };
  const dependencies = uses.filter((use) => use.targetId !== use.id);
  const groups: string[][] = [];
  while (remaining.size > 0) {
    const waiting = new Set(dependencies.filter((use) => remaining.has(use.id)).map((use) => use.targetId));
    const ready = [...remaining].filter((id) => !waiting.has(id));
    if (ready.length === 0) {
      return { blockers: dependencies.filter((use) => remaining.has(use.id)), groups: [], cycle: true };
    }
    groups.push(ready);
    ready.forEach((id) => remaining.delete(id));
  }
  return { blockers: [], groups, cycle: false };
}

export async function reviewDeletion(
  data: Pick<CmsDataAdapter, "listRecords">, registry: readonly CmsCollection[], collectionId: string, ids: string[]
): Promise<DeletePlan> {
  const targets = new Set(ids);
  const uses = await Promise.all(typedReferenceSources(registry, collectionId).map(async (source) => {
    const { records, total } = await data.listRecords(source.id);
    if (records.length !== total) throw new Error("The references list is incomplete.");
    return typedReferenceDetails(source, records, collectionId, targets);
  }));
  return orderDeletes(collectionId, ids, uses.flat());
}
