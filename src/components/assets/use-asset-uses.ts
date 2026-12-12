import { useEffect, useState } from "react";
import { useCmsBackend } from "../../cms/backend-context";
import { useCollections, type CollectionsView } from "../../workspace";
import { loadAssetUses, type AssetUseLookup } from "./asset-uses";

const selectCollections = (view: CollectionsView) => view.items;

/** Only return results for this site and these versions. Preserve confirmed uses on a partial read. */
export function useAssetUses(urls: string[]) {
  const { data } = useCmsBackend();
  const collections = useCollections(selectCollections);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([...new Set(urls.filter(Boolean))].sort());
  const [result, setResult] = useState<{
    key: string;
    data: typeof data;
    collections: typeof collections;
    attempt: number;
    lookup: AssetUseLookup;
  } | null>(null);

  useEffect(() => {
    if (key === "[]") return;
    let active = true;
    void loadAssetUses(data, collections, JSON.parse(key)).then((lookup) => {
      if (active) setResult({ key, data, collections, attempt, lookup });
    });
    return () => {
      active = false;
    };
  }, [collections, data, key, attempt]);

  const ready = result?.key === key && result.collections === collections && result.data === data && result.attempt === attempt;
  const lookup = key === "[]" ? { uses: [], complete: true } : ready ? result.lookup : null;
  return { lookup, retry: () => setAttempt(current => current + 1) };
}
