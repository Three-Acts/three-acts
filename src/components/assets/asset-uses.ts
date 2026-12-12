import { assetUseSources, findAssetUses, type AssetUse, type CmsCollection, type CmsDataAdapter } from "../../cms/types";

export { assetUseSources, findAssetUses, type AssetUse };

export type AssetUseLookup = { uses: AssetUse[]; complete: boolean };

export async function loadAssetUses(
  data: Pick<CmsDataAdapter, "listRecords">,
  registry: readonly CmsCollection[],
  urls: readonly string[]
): Promise<AssetUseLookup> {
  const groups = await Promise.allSettled(assetUseSources(registry).map(async (collection) => {
    const { records, total } = await data.listRecords(collection.id);
    return { uses: findAssetUses(collection, records, urls), complete: records.length >= total };
  }));
  return {
    uses: groups.flatMap((group) => group.status === "fulfilled" ? group.value.uses : []),
    complete: groups.every((group) => group.status === "fulfilled" && group.value.complete)
  };
}

/** "Two pages and one article", for the delete confirmation. */
export function describeUses(uses: AssetUse[]): string {
  const byCollection = new Map<string, { label: string; records: Set<string> }>();
  for (const use of uses) {
    const entry = byCollection.get(use.collectionId) ?? { label: use.collectionLabel, records: new Set<string>() };
    entry.records.add(use.recordId);
    byCollection.set(use.collectionId, entry);
  }
  const parts = [...byCollection.values()].map(({ label, records }) => {
    const count = records.size;
    const noun = label.toLowerCase();
    const singular = noun.endsWith("ies") ? `${noun.slice(0, -3)}y` : noun.endsWith("s") ? noun.slice(0, -1) : noun;
    return `${count === 1 ? "one" : count === 2 ? "two" : count} ${count === 1 ? singular : noun}`;
  });
  const sentence = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] ?? "";
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
