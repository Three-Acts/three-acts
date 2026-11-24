import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Ban, ChevronLeft, ChevronRight, FileText, TriangleAlert, Upload } from "lucide-react";
import type { CmsCollectionSummary, CmsField, CmsRecord, CmsRecordValue } from "../../cms/types";
import { useCmsBackend } from "../../cms/backend-context";
import { readCsvRecords, tableFromRecords, type CsvRecords } from "../../lib/csv";
import {
  autoMapColumns,
  clearMapping,
  fieldForColumn,
  guessHeaderRow,
  importableFields,
  mapColumn,
  previewImport,
  unmappedTitleField,
  withoutSkippedRows,
  type ImportMapping,
  type ImportReferenceIndexes
} from "../../lib/import-preview";
import { buildReferenceLabelIndex } from "../../lib/reference-labels";
import { hasPublishWorkflow } from "../../lib/records";
import { cn } from "@three-acts/utils";
import { BareIconButton, Button, buttonVariants, fileLabelFocusRing, inputVariants, Modal, panelHeaderClass, ScrollArea, Select } from "../atoms";
import { Toggle } from "../atoms/editor";

type ImportDialogProps = {
  collection: CmsCollectionSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (rows: Array<Record<string, CmsRecordValue>>) => void | Promise<void>;
};

type Step = "choose" | "header" | "map";
type HeaderChoice = "yes" | "no" | "unsure";

const typeLabels: Record<CmsField["type"], string> = {
  object: "Group",
  reference: "Reference",
  markdown: "Rich text",
  text: "Plain text",
  slug: "Slug",
  textarea: "Long text",
  number: "Number",
  boolean: "Switch",
  select: "Option",
  datetime: "Date",
  asset: "File URL",
  image: "Image",
  "image-gallery": "Image gallery",
  video: "Video",
  file: "File",
  link: "Link",
  readonly: "Read-only"
};

function typeLabel(field: CmsField) {
  const label = typeLabels[field.type] ?? field.type;
  return field.cardinality === "multiple" ? `Multi-${label.toLowerCase()}` : label;
}

function displayValue(value: CmsRecordValue): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return value === null || value === undefined ? "" : String(value);
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * CSV import in three steps: choose a file; confirm whether its first row is
 * the header (so columns can be matched to fields by name); then map and
 * review side by side — columns and the fields they feed on the left, the
 * current row as it will be imported on the right, one row at a time, where a
 * row can be skipped.
 */
export function ImportDialog({ collection, open, onOpenChange, onImport }: ImportDialogProps) {
  const id = useId();
  const [step, setStep] = useState<Step>("choose");
  const [records, setRecords] = useState<CsvRecords | null>(null);
  const [fileName, setFileName] = useState("");
  const [headerChoice, setHeaderChoice] = useState<HeaderChoice>("yes");
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [rowIndex, setRowIndex] = useState(0);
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

  const guess = useMemo(() => (records ? guessHeaderRow(records.records, collection) : null), [records, collection]);
  const hasHeader = headerChoice === "yes" || (headerChoice === "unsure" && Boolean(guess?.isHeader));
  const table = useMemo(() => (records ? tableFromRecords(records, { header: hasHeader }) : null), [records, hasHeader]);
  // Every row as it would import (for the row preview), and the rows that will
  // import (skips removed: their values, the issues that block, the count).
  const shown = useMemo(
    () => (table ? previewImport(table, collection, mapping, existingRecords, referenceIndexes) : null),
    [table, collection, mapping, existingRecords, referenceIndexes]
  );
  const preview = useMemo(
    () => (table ? previewImport(withoutSkippedRows(table, skipped), collection, mapping, existingRecords, referenceIndexes) : null),
    [table, skipped, collection, mapping, existingRecords, referenceIndexes]
  );

  useEffect(() => {
    if (!open) fileRead.current += 1;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    data.listRecords(collection.id)
      .then(({ records: loaded }) => { if (current) setExisting({ collectionId: collection.id, records: loaded }); })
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
          const { records: loaded } = await data.listRecords(collectionId);
          return [key, buildReferenceLabelIndex(target, loaded, valueField)] as const;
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
  // than in an effect) avoids an extra render pass.
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setStep("choose");
      setRecords(null);
      setFileName("");
      setMapping({});
      setSkipped(new Set());
      setRowIndex(0);
      setError(null);
      setIsImporting(false);
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const readId = ++fileRead.current;
    const reader = new FileReader();
    reader.onerror = () => {
      if (fileRead.current === readId) setError("Could not read that file. Choose it again or try another CSV.");
    };
    reader.onload = () => {
      if (fileRead.current !== readId) return;
      const parsed = readCsvRecords(String(reader.result ?? ""));
      if (!parsed.records.some((cells) => cells.some((cell) => cell.trim()))) {
        setError("That file has no columns.");
        return;
      }
      setError(null);
      setRecords(parsed);
      setFileName(file.name);
      // Start from the likelier answer; the editor confirms it on the next step.
      setHeaderChoice(guessHeaderRow(parsed.records, collection).isHeader ? "yes" : "no");
      setMapping({});
      setSkipped(new Set());
      setRowIndex(0);
      setStep("header");
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  function continueToMapping() {
    if (!table) return;
    // Header names let columns match fields by name; without them every column starts unmapped.
    setMapping(hasHeader ? autoMapColumns(table.headers, collection) : clearMapping(collection));
    setSkipped(new Set());
    setRowIndex(0);
    setStep("map");
  }

  async function handleImport() {
    if (!table || !preview || preview.issues.length || table.errors.length || importInFlight.current) return;
    importInFlight.current = true;
    setIsImporting(true);
    setError(null);
    try {
      await onImport(preview.rows);
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Import failed. Check the mapped values and try again.");
    } finally {
      importInFlight.current = false;
      setIsImporting(false);
    }
  }

  const canClose = () => {
    if (!importInFlight.current) onOpenChange(false);
  };

  const rowCount = table?.rows.length ?? 0;
  const importCount = preview?.rows.length ?? 0;
  const mappedCount = preview?.mappedFields.length ?? 0;
  const blockingIssues = (preview?.issues.length ?? 0) + (table?.errors.length ?? 0);
  // CSV row numbers with problems (skipped rows never block), and the next one after the row on screen.
  const problemRows = useMemo(() => {
    if (!table || !preview) return [];
    const numbers = new Set(preview.issues.map((issue) => issue.row));
    return table.rowNumbers.flatMap((number, index) => (numbers.has(number) ? [index] : []));
  }, [preview, table]);
  const nextProblem = problemRows.find((index) => index > rowIndex) ?? problemRows[0];

  const errorBanner = error ? (
    <p className="m-0 rounded-cms border border-cms-danger-line bg-cms-danger-surface px-2 py-1.5 text-cms-danger" role="alert">{error}</p>
  ) : null;

  const replaceFile = (
    <label className={cn(buttonVariants({ variant: "ghost" }), "cursor-pointer", fileLabelFocusRing)}>
      Replace file
      <input accept=".csv,text/csv" aria-label="Replace CSV file" className="sr-only" disabled={isImporting} onChange={handleFile} type="file" />
    </label>
  );

  if (step === "choose" || !records || !table) {
    return (
      <Modal className="w-180" footer={<Button onClick={canClose} type="button">Cancel</Button>} onClose={canClose} open={open} title={`Import into ${collection.label}`}>
        {errorBanner}
        <div className="grid place-items-center gap-3 py-10 text-center">
          <p className="m-0 max-w-90 text-cms-subtle">Choose a CSV, confirm its header row, map its columns to fields, and review the rows before creating new {publishable ? "unpublished " : ""}records.</p>
          <label className={cn(buttonVariants({ size: "md", variant: "primary" }), "cursor-pointer", fileLabelFocusRing)}>
            <Upload size={14} />
            Choose CSV file
            <input accept=".csv,text/csv" aria-label="Choose CSV file" className="sr-only" onChange={handleFile} type="file" />
          </label>
        </div>
      </Modal>
    );
  }

  const fileLine = (
    <div className="flex flex-wrap items-center gap-2 text-cms-muted">
      <FileText aria-hidden="true" size={14} />
      <span className="min-w-0 truncate font-medium text-cms-text">{fileName}</span>
      <span className="tabular-nums text-cms-subtle">{plural(rowCount, "row")} · {plural(table.headers.length, "column")}</span>
      <span className="ml-auto">{replaceFile}</span>
    </div>
  );

  if (step === "header") {
    const width = Math.max(...records.records.slice(0, 6).map((cells) => cells.length));
    const columns = Array.from({ length: width }, (_, index) => index);
    return (
      <Modal
        className="w-200"
        footer={(
          <>
            <Button onClick={canClose} type="button">Cancel</Button>
            <Button onClick={continueToMapping} type="button" variant="primary">
              Continue
              <ArrowRight aria-hidden="true" size={13} />
            </Button>
          </>
        )}
        onClose={canClose}
        open={open}
        title={`Import into ${collection.label}`}
      >
        <div className="grid gap-4">
          {errorBanner}
          {fileLine}
          <div className="grid items-start gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
            <fieldset className="m-0 grid min-w-0 gap-3 border-0 p-0">
              <legend className="mb-1 text-ui-lg font-semibold text-cms-text">Is the first row the header?</legend>
              <p className="m-0 text-cms-muted">A header row names the columns, so they can be matched to fields for you.</p>
              <div className="grid gap-0.5" role="radiogroup" aria-label="First row">
                <RadioOption checked={headerChoice === "yes"} label="Yes, it names the columns" name={`${id}-header`} onSelect={() => setHeaderChoice("yes")} />
                <RadioOption checked={headerChoice === "no"} label="No, it’s the first item" name={`${id}-header`} onSelect={() => setHeaderChoice("no")} />
                <RadioOption checked={headerChoice === "unsure"} label="I’m not sure" name={`${id}-header`} onSelect={() => setHeaderChoice("unsure")} />
              </div>
              {headerChoice === "unsure" && guess ? (
                <p className="m-0 text-cms-subtle" role="status">
                  {guess.isHeader
                    ? guess.matches
                      ? `${plural(guess.matches, "of its names matches a field", "of its names match fields")}, so it will be used as the header.`
                      : "Its cells read like column names over the values below, so it will be used as the header."
                    : "Its cells read like values, so it will be imported as an item."}
                </p>
              ) : null}
            </fieldset>
            <div aria-label="The file’s first rows" className="min-w-0 overflow-x-auto rounded-cms border border-cms-line-strong" role="region" tabIndex={0}>
              <table className="w-full border-collapse text-left text-ui">
                {hasHeader ? null : (
                  <thead className="bg-cms-surface text-cms-subtle">
                    <tr>{columns.map((column) => <th className="whitespace-nowrap px-3 py-2 font-medium" key={column} scope="col">Column {column + 1}</th>)}</tr>
                  </thead>
                )}
                <tbody>
                  {records.records.slice(0, 6).map((cells, index) => {
                    const isHeaderRow = hasHeader && index === 0;
                    return (
                      <tr className={cn("border-t border-cms-line first:border-t-0", isHeaderRow ? "bg-cms-raised font-medium text-cms-text" : "text-cms-muted")} key={index}>
                        {columns.map((column) => (
                          <td className={cn("max-w-44 truncate px-3 py-2", isHeaderRow && "border-b border-cms-line-strong")} key={column} title={cells[column] ?? ""}>{cells[column] ?? ""}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Modal>
    );
  }

  // --- Map and review ---------------------------------------------------------
  const current = Math.min(rowIndex, Math.max(rowCount - 1, 0));
  const shownRow = shown?.rows[current];
  const rowNumber = table.rowNumbers[current];
  const isSkipped = skipped.has(current);
  const rowIssues = isSkipped ? [] : (preview?.issues.filter((issue) => issue.row === rowNumber) ?? []);
  const mappedKeys = new Set(preview?.mappedFields.map((field) => field.key) ?? []);
  const columnOf = (key: string) => {
    const index = Number(mapping[key] ?? -1);
    return index >= 0 ? table.headers[index] : undefined;
  };
  const unmappedTitle = unmappedTitleField(collection, mapping, table.headers.length);
  const titleField = collection.titleField;
  const blankTitles = !unmappedTitle && titleField && preview ? preview.rows.filter((row) => !String(row[titleField] ?? "").trim()).length : 0;
  const setSkip = (skip: boolean) => setSkipped((previous) => {
    const next = new Set(previous);
    if (skip) next.add(current);
    else next.delete(current);
    return next;
  });

  return (
    <Modal
      className="h-modal-max-h w-288"
      footer={(
        <>
          <p className="m-0 mr-auto flex min-w-0 items-center gap-2 text-ui" role="status">
            {blockingIssues > 0 ? (
              <>
                <AlertCircle aria-hidden="true" className="shrink-0 text-cms-danger" size={13} />
                <span className="truncate text-cms-danger">
                  {table.errors.length ? "Fix the file’s format before importing." : `${plural(problemRows.length, "row has", "rows have")} problems. Fix the mapping or skip ${problemRows.length === 1 ? "it" : "them"}.`}
                </span>
                {problemRows.length && nextProblem !== undefined ? <Button onClick={() => setRowIndex(nextProblem)} type="button" variant="ghost">Show next problem</Button> : null}
              </>
            ) : (
              <span className="truncate text-cms-subtle">
                {mappedCount === 0 ? "Map at least one column to a field." : `Creates ${plural(importCount, publishable ? "unpublished record" : "record")}${skipped.size ? `, skipping ${skipped.size}` : ""}. Existing records are never updated.`}
              </span>
            )}
          </p>
          <Button disabled={isImporting} onClick={() => setStep("header")} type="button" variant="ghost">
            <ArrowLeft aria-hidden="true" size={13} />
            Back
          </Button>
          <Button disabled={isImporting} onClick={canClose} type="button">Cancel</Button>
          <Button disabled={isImporting || mappedCount === 0 || importCount === 0 || blockingIssues > 0} onClick={handleImport} type="button" variant="primary">
            {isImporting ? "Importing…" : `Import ${plural(importCount, "row")}`}
          </Button>
        </>
      )}
      onClose={canClose}
      open={open}
      scroll={false}
      title={`Import into ${collection.label}`}
    >
      <div className="grid min-h-0 flex-1 grid-rows-2 md:grid-cols-2 md:grid-rows-1">
        <section aria-labelledby={`${id}-mapping`} className="flex min-h-0 flex-col border-b border-cms-line md:border-b-0 md:border-r">
          <header className={cn(panelHeaderClass, "gap-2")}>
            <h3 className="m-0 text-ui font-semibold" id={`${id}-mapping`}>Field mapping</h3>
            <span className="tabular-nums text-cms-subtle">{mappedCount} of {plural(table.headers.length, "column")} imported</span>
            <span className="ml-auto flex items-center gap-1">
              {hasHeader ? <Button disabled={isImporting} onClick={() => setMapping(autoMapColumns(table.headers, collection))} type="button" variant="ghost">Match by name</Button> : null}
              <Button disabled={isImporting || mappedCount === 0} onClick={() => setMapping(clearMapping(collection))} type="button" variant="ghost">Clear all</Button>
            </span>
          </header>
          <ScrollArea className="flex min-h-0 flex-1 flex-col" viewportClassName="min-h-0 flex-1">
            <div className="grid gap-2 border-b border-cms-line px-3 py-2.5 empty:hidden">
              {errorBanner}
              {fileLine}
              {table.errors.length ? (
                <ul className="m-0 grid gap-1 rounded-cms border border-cms-danger-line bg-cms-danger-surface p-2.5 pl-6 text-cms-danger" role="alert">
                  {table.errors.map((message, index) => <li key={`csv-${index}`}>{message}</li>)}
                </ul>
              ) : null}
              {unmappedTitle || blankTitles > 0 ? (
                // A warning, not a blocker: untitled drafts can be named after import.
                <p className="m-0 flex items-start gap-2 text-cms-text">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 shrink-0 text-cms-draft" size={13} />
                  <span>
                    {unmappedTitle
                      ? `No column feeds ${unmappedTitle.label}, so ${importCount === 1 ? "this row" : `all ${importCount} rows`} will import as “Untitled”.`
                      : `${plural(blankTitles, "row has", "rows have")} no ${fields.find((field) => field.key === titleField)?.label ?? "title"} and will import as “Untitled”.`}
                  </span>
                </p>
              ) : null}
              {table.warnings.length ? (
                <ul className="m-0 grid gap-0.5 pl-4 text-cms-subtle">{table.warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul>
              ) : null}
            </div>
            <ul aria-label="Columns" className="m-0 list-none p-0">
              {table.headers.map((header, column) => {
                const fieldKey = fieldForColumn(mapping, column);
                const sample = table.rows[current]?.[header] ?? "";
                const fieldLabel = fields.find((field) => field.key === fieldKey)?.label;
                const issue = fieldLabel ? rowIssues.find((item) => item.field === fieldLabel) : undefined;
                return (
                  <li className="grid gap-1.5 border-b border-cms-line px-3 py-2.5" key={header}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", issue ? "bg-cms-danger" : fieldKey ? "bg-cms-success" : "bg-cms-track")} />
                      <span className="truncate font-medium text-cms-text">{header}</span>
                    </span>
                    <span className="grid grid-cols-2 gap-1.5">
                      <span className={cn(inputVariants({ tone: "display" }), "h-control min-w-0", issue && "border-cms-danger")} title={sample}>
                        <span className={cn("truncate", !sample && "text-cms-subtle")}>{sample || "Empty"}</span>
                      </span>
                      <Select
                        ariaLabel={`Field for the ${header} column`}
                        disabled={isImporting}
                        onValueChange={(next) => setMapping((previous) => mapColumn(previous, column, next || null))}
                        options={[
                          { label: "Don’t import", value: "", icon: <Ban aria-hidden="true" className="shrink-0 text-cms-subtle" size={12} /> },
                          ...fields.map((field) => {
                            const from = columnOf(field.key);
                            return {
                              label: field.label,
                              value: field.key,
                              trailing: from && from !== header ? <span className="shrink-0 truncate text-ui text-cms-subtle">from {from}</span> : undefined
                            };
                          })
                        ]}
                        value={fieldKey ?? ""}
                      />
                    </span>
                    {issue ? <span className="text-cms-danger">{issue.message}</span> : null}
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        </section>

        <section aria-labelledby={`${id}-row`} className="flex min-h-0 flex-col">
          <header className={cn(panelHeaderClass, "gap-1")}>
            <h3 className="m-0 mr-auto text-ui font-semibold" id={`${id}-row`}>Row preview</h3>
            <span aria-live="polite" className="mr-1 tabular-nums text-cms-muted">Row {current + 1} of {rowCount}</span>
            <BareIconButton aria-label="Previous row" disabled={current === 0} onClick={() => setRowIndex(current - 1)}>
              <ChevronLeft size={14} />
            </BareIconButton>
            <BareIconButton aria-label="Next row" disabled={current >= rowCount - 1} onClick={() => setRowIndex(current + 1)}>
              <ChevronRight size={14} />
            </BareIconButton>
          </header>
          <ScrollArea className="flex min-h-0 flex-1 flex-col" viewportClassName="min-h-0 flex-1">
            <div className="flex items-center justify-between gap-3 border-b border-cms-line px-3 py-2.5">
              <Toggle checked={isSkipped} disabled={isImporting} label="Skip this row" onChange={setSkip} />
              <span className="tabular-nums text-cms-subtle">CSV row {rowNumber}</span>
            </div>
            {isSkipped ? <p className="m-0 border-b border-cms-line px-3 py-2.5 text-cms-muted">This row won’t be imported.</p> : null}
            {rowIssues.length ? (
              <div className="grid gap-1 border-b border-cms-danger-line bg-cms-danger-surface px-3 py-2.5 text-cms-danger" role="alert">
                <p className="m-0 font-medium">{plural(rowIssues.length, "problem")} in this row. Change the mapping or skip the row.</p>
                <ul className="m-0 grid gap-0.5 pl-4">
                  {rowIssues.map((issue, index) => <li key={`${issue.field}-${index}`}>{issue.message}</li>)}
                </ul>
              </div>
            ) : null}
            <dl className={cn("m-0", isSkipped && "opacity-50")}>
              {fields.map((field) => {
                const mapped = mappedKeys.has(field.key);
                const value = displayValue(shownRow?.[field.key]);
                const issue = rowIssues.find((item) => item.field === field.label);
                return (
                  <div className="grid gap-1 border-b border-cms-line px-3 py-2.5" key={field.key}>
                    <dt className="flex flex-wrap items-baseline gap-x-1.5">
                      <span className="font-medium text-cms-text">{field.label}</span>
                      {field.required ? <span className="text-cms-danger" title={publishable ? "Required to publish" : "Required"}>*</span> : null}
                      <span className="text-cms-subtle">{typeLabel(field)}{mapped ? ` · from ${columnOf(field.key)}` : ""}</span>
                    </dt>
                    {field.helpText ? <dd className="m-0 text-cms-subtle">{field.helpText}</dd> : null}
                    <dd className={cn(inputVariants({ tone: "display" }), "m-0 h-auto items-start whitespace-pre-wrap break-words", issue && "border-cms-danger")}>
                      <RowValue mapped={mapped} value={value} />
                    </dd>
                    {issue ? <dd className="m-0 text-cms-danger">{issue.message}</dd> : null}
                  </div>
                );
              })}
            </dl>
          </ScrollArea>
        </section>
      </div>
    </Modal>
  );
}

function RowValue({ mapped, value }: { mapped: boolean; value: string }): ReactNode {
  if (!mapped) return <span className="text-cms-subtle">Not imported</span>;
  if (!value) return <span className="text-cms-subtle">Empty</span>;
  return <span className="line-clamp-6 text-cms-text">{value}</span>;
}

/** One answer in the header-row question: a native radio, styled as a dot. */
function RadioOption({ checked, label, name, onSelect }: { checked: boolean; label: string; name: string; onSelect: () => void }) {
  return (
    <label className="cursor-default">
      <input checked={checked} className="peer sr-only" name={name} onChange={onSelect} type="radio" />
      <span className="flex items-center gap-2 rounded-cms-sm px-1.5 py-1.5 text-cms-text hover:bg-cms-raised peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-solid peer-focus-visible:outline-cms-accent">
        <span aria-hidden="true" className={cn("size-3.5 shrink-0 rounded-full border bg-cms-surface", checked ? "border-4 border-cms-accent" : "border-cms-track")} />
        {label}
      </span>
    </label>
  );
}
