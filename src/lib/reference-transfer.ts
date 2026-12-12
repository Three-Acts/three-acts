import { parseMultipleValue, type CmsField, type ReferenceField } from "@three-acts/authoring/cms";
import type { CsvTable } from "./csv";
import type { ImportMapping, ImportReferenceIndexes } from "./import-preview";

export type ReferenceTransfer = ReadonlyMap<string, string>;
export type TransferTarget = {
  key: string;
  field: ReferenceField;
  source: string;
  choices?: ReadonlyMap<string, string>;
};

function sourceKey(field: ReferenceField, id: string) {
  return JSON.stringify([field.collectionId, id]);
}

function keys(field: ReferenceField, cell: string) {
  return field.cardinality === "multiple" ? parseMultipleValue(cell).map(String) : [cell];
}

export function transferLabel(field: ReferenceField, cell: string, choices?: ReadonlyMap<string, string>) {
  try {
    return keys(field, cell).map((id) => choices?.has(id) ? `${choices.get(id)} (${id})` : id).join(", ");
  } catch {
    return cell;
  }
}

/** The pilot handles flat ID columns only. Never transfer a nested reference as a raw ID. */
export function supportsTransfer(fields: CmsField[]): boolean {
  const containsReference = (field: CmsField): boolean =>
    field.type === "reference" || (field.type === "object" && field.fields.some(containsReference));
  return fields.some((field) => field.type === "reference") &&
    !fields.some((field) => field.type === "object" && containsReference(field));
}

/** Original IDs are only external keys. A matching destination ID is never an implicit match. */
export function transferTargets(
  fields: CmsField[], table: CsvTable, mapping: ImportMapping, indexes?: ImportReferenceIndexes
): TransferTarget[] {
  const result = new Map<string, TransferTarget>();
  for (const field of fields) {
    if (field.type !== "reference") continue;
    const header = table.headers[Number(mapping[field.key])];
    if (!header) continue;
    for (const row of table.rows) {
      try {
        for (const source of keys(field, row[header]).filter(Boolean)) {
          const key = sourceKey(field, source);
          result.set(key, { key, field, source, choices: indexes?.get(field.key) });
        }
      } catch { /* Normal preview validation reports malformed multiple values on the row. */ }
    }
  }
  return [...result.values()];
}

export function transferValue(field: ReferenceField, cell: string, transfer: ReferenceTransfer, choices?: ReadonlyMap<string, string>): string {
  const mapped = keys(field, cell).map((id) => {
    if (!id) return id;
    const destination = transfer.get(sourceKey(field, id));
    if (!destination || !choices?.has(destination)) throw new Error(`Choose a destination for “${id}” in Map references.`);
    return destination;
  });
  return field.cardinality === "multiple" ? JSON.stringify(mapped) : mapped[0];
}
