import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { FileText, TriangleAlert, Upload } from "lucide-react";
import type { CmsCollectionSummary, CmsRecord, CmsRecordValue } from "../../cms/types";
import { useCmsBackend } from "../../cms/backend-context";
import { parseCsv, type CsvTable } from "../../lib/csv";
import { autoMapColumns, IGNORE_COLUMN, importableFields, previewImport, unmappedTitleField, type ImportMapping, type ImportReferenceIndexes } from "../../lib/import-preview";
import { buildReferenceLabelIndex } from "../../lib/reference-labels";
import { hasPublishWorkflow } from "../../lib/records";
import { cn } from "@three-acts/utils";
import { Button, buttonVariants, fileLabelFocusRing, FormField, Modal, Select } from "../atoms";

type ImportDialogProps = {
  collection: CmsCollectionSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (rows: Array<Record<string, CmsRecordValue>>) => void | Promise<void>;
};

export function ImportDialog({ collection, open, onOpenChange, onImport }: ImportDialogProps) {
  const [table, setTable] = useState<CsvTable | null>(null);
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [error, setError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  const fileRead = useRef(0);
  const importInFlight = useRef(false);
  const fields = useMemo(() => importableFields(collection), [collection]);
  const publishable = hasPublishWorkflow(collection);
  const { data } = useCmsBackend();
  // Current records, so the preview can flag unique values (slugs) already in
  // use. Best effort: if they can't be loaded the server still refuses them.
  const [existing, setExisting] = useState<{ collectionId: string; records: CmsRecord[] } | null>(null);
  const existingRecords = existing?.collectionId === collection.id ? existing.records : undefined;
  // Reference targets (authors, categories, …), so the preview flags a value
  // that matches no record. Also best effort: targets that fail to load are skipped.
  const [references, setReferences] = useState<{ collectionId: string; indexes: ImportReferenceIndexes } | null>(null);
  const referenceIndexes = references?.collectionId === collection.id ? references.indexes : undefined;
  const preview = useMemo(
    () => table ? previewImport(table, collection, mapping, existingRecords, referenceIndexes) : null,
    [table, collection, mapping, existingRecords, referenceIndexes]
  );

  useEffect(() => {
    if (!open) fileRead.current += 1;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    data.listRecords(collection.id)
      .then(({ records }) => { if (current) setExisting({ collectionId: collection.id, records }); })
      .catch(() => undefined);
    return () => { current = false; };
  }, [collection.id, data, open]);

  useEffect(() => {
    if (!open) return;
    const referenceFields = fields.flatMap((field) => field.type === "reference" ? [{ key: field.key, collectionId: field.collectionId, valueField: "$id" }] : field.type === "text" && field.reference ? [{ key: field.key, ...field.reference }] : []);
    if (!referenceFields.length) return;
    let current = true;
    data.listCollections()
      .then((collections) => Promise.all(referenceFields.map(async ({ key, collectionId, valueField }) => {
        const target = collections.find((candidate) => candidate.id === collectionId);
        if (!target) return null;
        try {
          const { records } = await data.listRecords(collectionId);
          return [key, buildReferenceLabelIndex(target, records, valueField)] as const;
        } catch {
          return null;
        }
      })))
      .then((entries) => {
        if (current) setReferences({ collectionId: collection.id, indexes: new Map(entries.filter((entry) => entry !== null)) });
      })
      .catch(() => undefined);
    return () => { current = false; };
  }, [collection.id, data, fields, open]);

  // The dialog stays mounted between opens, so its own state has to be reset
  // by hand each time it's reopened. Adjusting state during render (rather
  // than in an effect) avoids an extra render pass: React re-renders
  // immediately when it sees state change while rendering.
  if (open !== prevOpen) {
    setPrevOpen(open);

    if (open) {
      setTable(null);
      setFileName("");
      setMapping({});
      setError(null);
      setIsImporting(false);
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const readId = ++fileRead.current;
    const reader = new FileReader();
    reader.onerror = () => {
      if (fileRead.current === readId) setError("Could not read that file. Choose it again or try another CSV.");
    };
    reader.onload = () => {
      if (fileRead.current !== readId) return;
      const parsed = parseCsv(String(reader.result ?? ""));

      if (parsed.headers.length === 0) {
        setError("That file has no columns.");
        return;
      }

      setError(null);
      setTable(parsed);
      setFileName(file.name);
      setMapping(autoMapColumns(parsed.headers, collection));
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  async function handleImport() {
    if (!table || !preview || preview.issues.length || table.errors.length || importInFlight.current) {
      return;
    }

    importInFlight.current = true;
    setIsImporting(true);
    setError(null);

    try {
      await onImport(preview.rows);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Import failed. Check the mapped values and try again.");
    } finally {
      importInFlight.current = false;
      setIsImporting(false);
    }
  }

  const mappedCount = preview?.mappedFields.length ?? 0;
  const unmappedTitle = table ? unmappedTitleField(collection, mapping, table.headers.length) : null;
  const titleField = collection.titleField;
  const blankTitles = !unmappedTitle && titleField && preview ? preview.rows.filter((row) => !String(row[titleField] ?? "").trim()).length : 0;
  const rowCount = table?.rows.length ?? 0;
  const issueCount = (preview?.issues.length ?? 0) + (table?.errors.length ?? 0);
  const canClose = () => {
    if (!importInFlight.current) onOpenChange(false);
  };

  const footer = table ? (
    <>
      <Button disabled={isImporting} onClick={canClose} type="button">
        Cancel
      </Button>
      <Button disabled={isImporting || mappedCount === 0 || rowCount === 0 || issueCount > 0} onClick={handleImport} type="button" variant="primary">
        {isImporting ? "Importing…" : `Import ${rowCount} ${rowCount === 1 ? "row" : "rows"}`}
      </Button>
    </>
  ) : (
    <Button onClick={canClose} type="button">
      Cancel
    </Button>
  );

  return (
    <Modal className="w-180" footer={footer} onClose={canClose} open={open} title={`Import into ${collection.label}`}>
      {error ? (
        <p className="mb-3 rounded-cms border border-cms-danger-line bg-cms-danger-surface px-2 py-1.5 text-cms-danger" role="alert">
          {error}
        </p>
      ) : null}

      {table ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2 text-cms-muted">
            <FileText size={14} />
            <span className="truncate font-medium text-cms-text">{fileName}</span>
            <span className="tabular-nums text-cms-subtle">
              {table.rows.length} {table.rows.length === 1 ? "row" : "rows"} · {table.headers.length} {table.headers.length === 1 ? "column" : "columns"}
            </span>
            <label className={cn(buttonVariants({ variant: "ghost" }), "ml-auto cursor-pointer", fileLabelFocusRing)}>
              Replace file
              <input accept=".csv,text/csv" aria-label="Replace CSV file" className="sr-only" disabled={isImporting} onChange={handleFile} type="file" />
            </label>
          </div>
          <p className="m-0 rounded-cms border border-cms-line-strong bg-cms-surface p-3 text-cms-muted">
            Creates {rowCount} new {publishable ? "unpublished " : ""}{rowCount === 1 ? "record" : "records"}. Existing records are never updated. IDs, publish status and read-only fields are ignored.
          </p>
          {table.warnings.length > 0 ? (
            <ul className="m-0 grid gap-0.5 pl-4 text-cms-subtle">
              {table.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`}>{warning}</li>
              ))}
            </ul>
          ) : null}
          <p className="m-0 text-cms-subtle">
            Match collection fields to CSV columns. Unmapped fields keep their empty defaults.{" "}
            <span className="whitespace-nowrap"><span aria-hidden="true" className="text-cms-danger">*</span> {publishable ? "Required to publish." : "Required."}</span>
          </p>
          <div className="grid gap-2">
            {fields.map((field) => (
              <FormField
                className="mb-0! grid-cols-mapping items-center"
                key={field.key}
                label={<>{field.label}{field.required ? <span className="sr-only"> (required{publishable ? " to publish" : ""})</span> : null}</>}
                required={field.required}
              >
                <Select
                  disabled={isImporting}
                  onValueChange={(next) => setMapping((current) => ({ ...current, [field.key]: next }))}
                  options={[{ label: "— Ignore —", value: IGNORE_COLUMN }, ...table.headers.map((header, index) => ({ label: header, value: String(index) }))]}
                  value={mapping[field.key] ?? IGNORE_COLUMN}
                />
              </FormField>
            ))}
          </div>
          {unmappedTitle || blankTitles > 0 ? (
            // A warning, not a blocker: untitled drafts can be named after import.
            <p className="m-0 flex items-start gap-2 rounded-cms border border-cms-line-strong bg-cms-surface p-3 text-cms-text">
              <TriangleAlert aria-hidden="true" className="mt-0.5 shrink-0 text-cms-draft" size={14} />
              <span>
                {unmappedTitle
                  ? `${unmappedTitle.label} isn’t mapped to a column, so ${rowCount === 1 ? "this row" : `all ${rowCount} rows`} will import as “Untitled”. Map it above, or add titles after import.`
                  : `${blankTitles} ${blankTitles === 1 ? "row has" : "rows have"} no ${importableFields(collection).find((field) => field.key === titleField)?.label ?? "title"} and will import as “Untitled”.`}
              </span>
            </p>
          ) : null}
          {issueCount > 0 ? (
            <div className="rounded-cms border border-cms-danger-line bg-cms-danger-surface p-3 text-cms-danger" role="alert">
              <p className="m-0 font-medium">Fix {issueCount} {issueCount === 1 ? "issue" : "issues"} before importing.</p>
              <ul className="mb-0 mt-2 grid gap-1 pl-4">
                {table.errors.map((message, index) => <li key={`csv-${index}`}>{message}</li>)}
                {preview?.issues.slice(0, 10).map((issue, index) => <li key={`${issue.row}-${issue.field}-${index}`}>Row {issue.row} · {issue.message}</li>)}
              </ul>
              {(preview?.issues.length ?? 0) > 10 ? <p className="mb-0 mt-2">Showing the first 10 row issues.</p> : null}
            </div>
          ) : null}
          {preview && mappedCount > 0 ? (
            <section aria-label="Import preview" className="min-w-0 border-t border-cms-line pt-3">
              <h3 className="m-0 text-ui-lg font-semibold">Preview · first {Math.min(rowCount, 5)} of {rowCount} rows</h3>
              <div className="mt-2 max-w-full overflow-x-auto rounded-cms border border-cms-line-strong" tabIndex={0}>
                <table className="w-full border-collapse text-left text-ui">
                  <thead className="bg-cms-surface text-cms-muted"><tr><th className="px-3 py-2 font-medium" scope="col">Row</th>{preview.mappedFields.map((field) => <th className="min-w-32 px-3 py-2 font-medium" key={field.key} scope="col">{field.label}</th>)}</tr></thead>
                  <tbody>{preview.rows.slice(0, 5).map((row, index) => <tr className="border-t border-cms-line" key={index}><th className="px-3 py-2 font-normal tabular-nums text-cms-subtle" scope="row">{table.rowNumbers[index]}</th>{preview.mappedFields.map((field) => <td className="max-w-64 px-3 py-2 align-top" key={field.key}><span className="line-clamp-3 break-words whitespace-pre-wrap">{String(row[field.key] ?? "") || "—"}</span></td>)}</tr>)}</tbody>
                </table>
              </div>
              {preview.incompleteCount > 0 ? <p className="mb-0 mt-2 text-cms-subtle">{preview.incompleteCount} {preview.incompleteCount === 1 ? "record needs" : "records need"} required content{publishable ? " before publishing" : ""}. You can complete it after import.</p> : null}
            </section>
          ) : null}
        </div>
      ) : (
        <div className="grid place-items-center gap-3 py-10 text-center">
          <p className="m-0 max-w-90 text-cms-subtle">Choose a CSV, map its columns, and review the rows before creating new {publishable ? "unpublished " : ""}records.</p>
          <label className={cn(buttonVariants({ size: "md", variant: "primary" }), "cursor-pointer", fileLabelFocusRing)}>
            <Upload size={14} />
            Choose CSV file
            <input accept=".csv,text/csv" aria-label="Choose CSV file" className="sr-only" onChange={handleFile} type="file" />
          </label>
        </div>
      )}
    </Modal>
  );
}
