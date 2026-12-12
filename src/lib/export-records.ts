import type { CmsCollection, CmsRecord, CmsRecordValue } from "../cms/types";
import { toCsv } from "./csv";
import { submissionBackup, submissionCell } from "./submission-backup";
import { hasPublishWorkflow } from "./records";

export function recordsToCsv(collection: CmsCollection, records: CmsRecord[]): string {
  const forms = collection.id === "form-submissions";
  const fieldKeys = collection.fields.map((field) => field.key).filter((key) => !forms || key !== "briefName");
  const publishable = hasPublishWorkflow(collection);
  const headers = ["id", ...(publishable ? ["publishStatus"] : []), "createdAt", "modifiedAt",
    ...fieldKeys.map((key) => forms && key === "consent" ? "legacyConsent" : key)];
  // Pass raw values (not pre-stringified) so escapeCsvCell can tell a
  // genuinely numeric cell apart from a string that merely looks like one.
  const rows: CmsRecordValue[][] = records.map((record) => [
    record.id,
    ...(publishable ? [record.publishStatus] : []),
    record.createdAt,
    record.modifiedAt,
    ...fieldKeys.map((key) => forms ? submissionCell(key, record.values[key]) : record.values[key])
  ]);

  return toCsv(headers, rows);
}

function downloadCsv(fileName: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function exportTimestamp(): string {
  const now = new Date();
  const pad = (part: number) => String(part).padStart(2, "0");
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;

  return `${date}-${time}`;
}

/** Downloads the records as CSV and returns the file's name. */
export function exportRecords(collection: CmsCollection, records: CmsRecord[], format?: "backup"): string {
  const fileName = `${collection.id}-${format === "backup" ? "backup-" : ""}${exportTimestamp()}.csv`;
  downloadCsv(fileName, format === "backup" ? submissionBackup(collection, records) : recordsToCsv(collection, records));
  return fileName;
}
