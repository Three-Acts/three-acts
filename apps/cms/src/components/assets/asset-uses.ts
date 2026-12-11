import { collectionRegistry } from "@three-acts/authoring/cms";
import type { CmsCollection, CmsRecord } from "../../cms/types";

/** One field of one record that points at an asset. */
export type AssetUse = {
  assetUrl: string;
  collectionId: string;
  collectionLabel: string;
  recordId: string;
  recordTitle: string;
  fieldLabel: string;
};

/** Field types that can hold a file's address. Rich text embeds images by URL too. */
const FILE_FIELD_TYPES = new Set(["image", "image-gallery", "asset", "file", "video", "link", "richText"]);

/** Collections whose records can point at an asset (the library itself excluded). */
export function assetUseSources(registry: CmsCollection[] = collectionRegistry): CmsCollection[] {
  return registry.filter((collection) => collection.id !== "media-library" && collection.fields.some((field) => FILE_FIELD_TYPES.has(field.type)));
}

/** Every field of `records` whose value mentions one of `urls`. */
export function findAssetUses(collection: CmsCollection, records: CmsRecord[], urls: string[]): AssetUse[] {
  const wanted = urls.filter(Boolean);
  if (wanted.length === 0) return [];
  const fields = collection.fields.filter((field) => FILE_FIELD_TYPES.has(field.type));
  const uses: AssetUse[] = [];
  for (const record of records) {
    const title = collection.titleField ? record.values[collection.titleField] : undefined;
    for (const field of fields) {
      const value = record.values[field.key];
      const serialized = typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);
      for (const url of wanted) {
        if (!serialized.includes(url)) continue;
        uses.push({
          assetUrl: url,
          collectionId: collection.id,
          collectionLabel: collection.label,
          recordId: record.id,
          recordTitle: (typeof title === "string" && title) || "Untitled",
          fieldLabel: field.label
        });
      }
    }
  }
  return uses;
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
