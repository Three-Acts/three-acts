import { useEffect, useState } from "react";
import { useCmsBackend } from "../../cms/backend-context";
import type { CmsDataAdapter } from "../../cms/types";
import { assetUseSources, findAssetUses, type AssetUse } from "./asset-uses";

async function loadAssetUses(data: CmsDataAdapter, urls: string[]): Promise<AssetUse[]> {
  const groups = await Promise.all(assetUseSources().map(async (collection) => {
    const { records } = await data.listRecords(collection.id);
    return findAssetUses(collection, records, urls);
  }));
  return groups.flat();
}

/**
 * Where these assets are used, looked up when the set of URLs changes. Null
 * while loading; an empty list when nothing uses them or the lookup failed
 * (usage is advice, never a reason to block).
 */
export function useAssetUses(urls: string[]): AssetUse[] | null {
  const { data } = useCmsBackend();
  const key = [...urls].sort().join("\n");
  const [result, setResult] = useState<{ key: string; uses: AssetUse[] } | null>(null);

  useEffect(() => {
    if (!key) return;
    let active = true;
    loadAssetUses(data, key.split("\n"))
      .then((uses) => {
        if (active) setResult({ key, uses });
      })
      .catch(() => {
        if (active) setResult({ key, uses: [] });
      });
    return () => {
      active = false;
    };
  }, [data, key]);

  if (!key) return [];
  return result?.key === key ? result.uses : null;
}
