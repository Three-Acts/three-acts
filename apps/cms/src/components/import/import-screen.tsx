import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { ArrowLeft, ArrowRight, Ban, ChevronLeft, ChevronRight, FileText } from "lucide-react";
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
import { BareIconButton, Button, buttonVariants, fileLabelFocusRing, inputVariants, PanelHeader, panelHeaderClass, ScrollArea, Select, useToast, type ToastOptions } from "../atoms";
import { FileDropZone, Toggle } from "../atoms/editor";

type ImportScreenProps = {
  collection: CmsCollectionSummary;
  /** Creates the records; rejects with the reason when the import is refused. */
  onImport: (rows: Array<Record<string, CmsRecordValue>>) => Promise<void>;
  /** Leaves the import (Cancel, the back arrow) for the collection. */
  onClose: () => void;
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

type ToastKey = "file" | "format" | "extra-cells" | "untitled" | "problems" | "failed";

/**
 * Toasts the screen owns, one per kind of message: pushing a kind again
 * updates its toast rather than stacking another, and `clear` dismisses it.
 * Base UI flushes toast changes synchronously, which React rejects inside an
 * effect, so every call runs on the next task.
 */
function useScreenToasts() {
  const toast = useToast();
  const ids = useRef(new Map<ToastKey, string>());
  const notify = useCallback((key: ToastKey, options: ToastOptions) => {
    window.setTimeout(() => {
      const existing = ids.current.get(key);
      const withClose: ToastOptions = { ...options, onClose: () => { if (ids.current.get(key) === id) ids.current.delete(key); options.onClose?.(); } };
      let id = existing ?? "";
      if (existing) toast.update(existing, withClose);
      else {
        id = toast.push(withClose);
        ids.current.set(key, id);
      }
    }, 0);
  }, [toast]);
  const clear = useCallback((...keys: ToastKey[]) => {
    window.setTimeout(() => {
      for (const key of keys) {
        const id = ids.current.get(key);
        ids.current.delete(key);
        if (id) toast.dismiss(id);
      }
    }, 0);
  }, [toast]);
  const clearAll = useCallback(() => clear(...ids.current.keys()), [clear]);
  return useMemo(() => ({ notify, clear, clearAll }), [clear, clearAll, notify]);
}

/**
 * CSV import as a screen in place of the collection's table. Three steps:
 * choose a file; confirm whether its first row is the header (so columns can
 * be matched to fields by name); then map and review side by side — columns
 * and the fields they feed on the left, the current row as it will import on
 * the right, one row at a time, where a row can be skipped. Nothing here
 * pushes the layout around: every failure is a toast that stays until it is
 * dismissed or no longer applies, and a bad value is marked on its own field.
 */
export function ImportScreen({ collection, onImport, onClose }: ImportScreenProps) {
  const id = useId();
  const [step, setStep] = useState<Step>("choose");
  const [records, setRecords] = useState<CsvRecords | null>(null);
  const [fileName, setFileName] = useState("");
  const [headerChoice, setHeaderChoice] = useState<HeaderChoice>("yes");
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [rowIndex, setRowIndex] = useState(0);
  const [isImporting, setIsImporting] = useState(false);
  const fileRead = useRef(0);
  const importInFlight = useRef(false);
  const fields = useMemo(() => importableFields(collection), [collection]);
  const publishable = hasPublishWorkflow(collection);
  const { data } = useCmsBackend();
  const toasts = useScreenToasts();
  const { clearAll } = toasts;
  // Current records, so the preview can flag unique values (slugs) already in
  // use. Best effort: if they can't be loaded the server still refuses them.
  const [existing, setExisting] = useState<CmsRecord[] | undefined>(undefined);
  // Reference targets (authors, categories, …), so the preview flags a value
  // that matches no record. Also best effort: targets that fail to load are skipped.
  const [referenceIndexes, setReferenceIndexes] = useState<ImportReferenceIndexes | undefined>(undefined);

  const guess = useMemo(() => (records ? guessHeaderRow(records.records, collection) : null), [records, collection]);
  const hasHeader = headerChoice === "yes" || (headerChoice === "unsure" && Boolean(guess?.isHeader));
  const table = useMemo(() => (records ? tableFromRecords(records, { header: hasHeader }) : null), [records, hasHeader]);
  // Every row as it would import (for the row preview), and the rows that will
  // import (skips removed: their values, the issues that block, the count).
  const shown = useMemo(() => (table ? previewImport(table, collection, mapping, existing, referenceIndexes) : null), [table, collection, mapping, existing, referenceIndexes]);
  const preview = useMemo(
    () => (table ? previewImport(withoutSkippedRows(table, skipped), collection, mapping, existing, referenceIndexes) : null),
    [table, skipped, collection, mapping, existing, referenceIndexes]
  );

  useEffect(() => {
    let current = true;
    data.listRecords(collection.id).then(({ records: loaded }) => { if (current) setExisting(loaded); }).catch(() => undefined);
    return () => { current = false; };
  }, [collection.id, data]);

  useEffect(() => {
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
      .then((entries) => { if (current) setReferenceIndexes(new Map(entries.filter((entry) => entry !== null))); })
      .catch(() => undefined);
    return () => { current = false; };
  }, [data, fields]);

  // The screen's messages belong to it: leaving dismisses them.
  useEffect(() => () => clearAll(), [clearAll]);

  const rowCount = table?.rows.length ?? 0;
  const importCount = preview?.rows.length ?? 0;
  const mappedCount = preview?.mappedFields.length ?? 0;
  const formatErrors = table?.errors ?? [];
  // Row indexes with problems (skipped rows never block), in file order.
  const problemRows = useMemo(() => {
    if (!table || !preview) return [];
    const numbers = new Set(preview.issues.map((issue) => issue.row));
    return table.rowNumbers.flatMap((number, index) => (numbers.has(number) ? [index] : []));
  }, [preview, table]);
  const unmappedTitle = step === "map" && table ? unmappedTitleField(collection, mapping, table.headers.length) : null;
  const current = Math.min(rowIndex, Math.max(rowCount - 1, 0));
  const nextProblem = problemRows.find((index) => index > current) ?? problemRows[0];

  // A file that doesn't parse cleanly says so once, and again only when the file changes.
  const firstFormatError = formatErrors[0];
  const formatErrorCount = formatErrors.length;
  useEffect(() => {
    if (!firstFormatError) {
      toasts.clear("format");
      return;
    }
    toasts.notify("format", {
      tone: "error",
      emphasis: "tinted",
      title: "This file’s format needs fixing",
      description: formatErrorCount > 1 ? `${firstFormatError} (and ${plural(formatErrorCount - 1, "more problem")})` : firstFormatError
    });
  }, [firstFormatError, formatErrorCount, toasts]);

  const firstWarning = table?.warnings[0];
  const warningCount = table?.warnings.length ?? 0;
  useEffect(() => {
    if (!firstWarning || step !== "map") return;
    toasts.notify("extra-cells", {
      tone: "warning",
      title: warningCount > 1 ? `${plural(warningCount, "row has", "rows have")} extra cells` : "A row has extra cells",
      description: firstWarning,
      duration: 8000
    });
  }, [firstWarning, step, toasts, warningCount]);

  // A warning, not a blocker: untitled drafts can be named after import.
  const untitledLabel = unmappedTitle?.label;
  useEffect(() => {
    if (!untitledLabel) {
      toasts.clear("untitled");
      return;
    }
    toasts.notify("untitled", {
      tone: "warning",
      title: `No column feeds ${untitledLabel}`,
      description: `Rows will import as “Untitled”. Map a column to ${untitledLabel}, or name them after import.`
    });
  }, [toasts, untitledLabel]);

  // Problems found when Import was pressed clear themselves once fixed or skipped.
  useEffect(() => {
    if (problemRows.length === 0 && formatErrorCount === 0) toasts.clear("problems");
  }, [formatErrorCount, problemRows.length, toasts]);

  function handleFile(file: File | undefined) {
    if (!file) return;
    const readId = ++fileRead.current;
    const reader = new FileReader();
    reader.onerror = () => {
      if (fileRead.current === readId) toasts.notify("file", { tone: "error", emphasis: "tinted", title: "Couldn’t read that file", description: "Choose it again or try another CSV." });
    };
    reader.onload = () => {
      if (fileRead.current !== readId) return;
      const parsed = readCsvRecords(String(reader.result ?? ""));
      if (!parsed.records.some((cells) => cells.some((cell) => cell.trim()))) {
        toasts.notify("file", { tone: "error", emphasis: "tinted", title: "That file has no columns", description: `“${file.name}” is empty. Choose a CSV with a row of values.` });
        return;
      }
      toasts.clear("file", "problems", "failed", "untitled", "extra-cells");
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
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    handleFile(event.target.files?.[0]);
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
    if (!table || !preview || importInFlight.current) return;
    if (formatErrorCount) {
      toasts.notify("problems", { tone: "error", emphasis: "tinted", title: "Fix the file before importing", description: firstFormatError });
      return;
    }
    if (problemRows.length) {
      const first = problemRows.find((index) => index >= current) ?? problemRows[0];
      toasts.notify("problems", {
        tone: "error",
        emphasis: "tinted",
        title: `${plural(problemRows.length, "row has", "rows have")} problems`,
        description: `Fix the mapping or skip ${problemRows.length === 1 ? "it" : "them"}, then import. Nothing was imported.`,
        actions: [{ label: problemRows.length === 1 ? "Show the row" : "Show next problem", onClick: () => setRowIndex(first) }]
      });
      setRowIndex(first);
      return;
    }
    importInFlight.current = true;
    setIsImporting(true);
    toasts.clear("failed", "problems");
    try {
      await onImport(preview.rows);
    } catch (error) {
      toasts.notify("failed", {
        tone: "error",
        emphasis: "tinted",
        title: "Import failed",
        description: error instanceof Error ? error.message : "Check the mapped values and try again.",
        actions: [{ label: "Try again", onClick: () => void handleImport() }]
      });
    } finally {
      importInFlight.current = false;
      setIsImporting(false);
    }
  }

  const close = () => {
    if (!importInFlight.current) onClose();
  };

  const replaceFile = (
    <label className={cn(buttonVariants({ variant: "ghost" }), "cursor-pointer", fileLabelFocusRing)}>
      Replace file
      <input accept=".csv,text/csv" aria-label="Replace CSV file" className="sr-only" disabled={isImporting} onChange={chooseFile} type="file" />
    </label>
  );

  const header = (actions: ReactNode, middle?: ReactNode) => (
    <PanelHeader className="gap-2">
      <BareIconButton aria-label={`Back to ${collection.label}`} disabled={isImporting} onClick={close}>
        <ArrowLeft size={14} />
      </BareIconButton>
      <h2 className="m-0 shrink-0 text-title font-semibold text-cms-text">Import into {collection.label}</h2>
      {records && table ? (
        <span className="flex min-w-0 items-center gap-1.5 text-ui text-cms-subtle">
          <FileText aria-hidden="true" className="shrink-0" size={13} />
          <span className="truncate font-medium text-cms-muted">{fileName}</span>
          <span className="shrink-0 tabular-nums">{plural(rowCount, "row")} · {plural(table.headers.length, "column")}</span>
        </span>
      ) : null}
      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {middle}
        {actions}
      </span>
    </PanelHeader>
  );

  if (step === "choose" || !records || !table) {
    return (
      <section aria-label={`Import into ${collection.label}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {header(<Button onClick={close}>Cancel</Button>)}
        <div className="grid flex-1 place-items-center overflow-auto p-6">
          <div className="grid w-full max-w-xl gap-4 text-center">
            <p className="m-0 text-ui text-cms-muted">Choose a CSV, confirm its header row, map its columns to fields, and review the rows before creating new {publishable ? "unpublished " : ""}records. Existing records are never updated.</p>
            <FileDropZone
              accept=".csv,text/csv"
              icon={<FileText aria-hidden="true" className="text-cms-muted" size={20} />}
              inputId={`${id}-file`}
              onFiles={(files) => handleFile(files[0])}
              onRejected={() => toasts.notify("file", { tone: "error", emphasis: "tinted", title: "That isn’t a CSV file", description: "Choose a .csv file exported from a spreadsheet or another CMS." })}
              subtitle="or click to browse for a file"
              title="Drag a CSV here"
            />
          </div>
        </div>
      </section>
    );
  }

  if (step === "header") {
    const width = Math.max(...records.records.slice(0, 6).map((cells) => cells.length));
    const columns = Array.from({ length: width }, (_, index) => index);
    return (
      <section aria-label={`Import into ${collection.label}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {header(
          <>
            {replaceFile}
            <Button onClick={close}>Cancel</Button>
            <Button onClick={continueToMapping} variant="primary">
              Continue
              <ArrowRight aria-hidden="true" size={13} />
            </Button>
          </>
        )}
        <ScrollArea className="flex min-h-0 flex-1 flex-col" viewportClassName="min-h-0 flex-1">
          <div className="mx-auto grid w-full max-w-5xl items-start gap-6 p-6 text-ui md:grid-cols-[16rem_minmax(0,1fr)]">
            <fieldset className="m-0 grid min-w-0 gap-3 border-0 p-0">
              <legend className="mb-1 text-ui-lg font-semibold text-cms-text">Is the first row the header?</legend>
              <p className="m-0 text-cms-muted">A header row names the columns, so they can be matched to fields for you.</p>
              <div aria-label="First row" className="grid gap-0.5" role="radiogroup">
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
                  {records.records.slice(0, 8).map((cells, index) => {
                    const isHeaderRow = hasHeader && index === 0;
                    return (
                      <tr className={cn("border-t border-cms-line first:border-t-0", isHeaderRow ? "bg-cms-raised font-medium text-cms-text" : "text-cms-muted")} key={index}>
                        {columns.map((column) => (
                          <td className={cn("max-w-48 truncate px-3 py-2", isHeaderRow && "border-b border-cms-line-strong")} key={column} title={cells[column] ?? ""}>{cells[column] ?? ""}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </ScrollArea>
      </section>
    );
  }

  // --- Map and review ---------------------------------------------------------
  const shownRow = shown?.rows[current];
  const rowNumber = table.rowNumbers[current];
  const isSkipped = skipped.has(current);
  const rowIssues = isSkipped ? [] : (preview?.issues.filter((issue) => issue.row === rowNumber) ?? []);
  const mappedKeys = new Set(preview?.mappedFields.map((field) => field.key) ?? []);
  const columnOf = (key: string) => {
    const index = Number(mapping[key] ?? -1);
    return index >= 0 ? table.headers[index] : undefined;
  };
  const setSkip = (skip: boolean) => setSkipped((previous) => {
    const next = new Set(previous);
    if (skip) next.add(current);
    else next.delete(current);
    return next;
  });

  const pager = (
    <span className="mr-1.5 flex items-center gap-0.5 border-r border-cms-line pr-2">
      <span aria-live="polite" className="mr-1 text-ui tabular-nums text-cms-muted">Row {current + 1} of {rowCount}</span>
      <BareIconButton aria-label="Previous row" disabled={current === 0} onClick={() => setRowIndex(current - 1)}>
        <ChevronLeft size={14} />
      </BareIconButton>
      <BareIconButton aria-label="Next row" disabled={current >= rowCount - 1} onClick={() => setRowIndex(current + 1)}>
        <ChevronRight size={14} />
      </BareIconButton>
      {problemRows.length && nextProblem !== undefined ? (
        <Button aria-label={`Show the next row with problems (${plural(problemRows.length, "row")})`} onClick={() => setRowIndex(nextProblem)} variant="ghost">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-cms-danger" />
          {plural(problemRows.length, "problem row")}
        </Button>
      ) : null}
    </span>
  );

  return (
    <section aria-label={`Import into ${collection.label}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
      {header(
        <>
          <Button disabled={isImporting} onClick={() => setStep("header")} variant="ghost">
            <ArrowLeft aria-hidden="true" size={13} />
            Back
          </Button>
          <Button disabled={isImporting} onClick={close}>Cancel</Button>
          <Button disabled={isImporting || mappedCount === 0 || importCount === 0} onClick={() => void handleImport()} variant="primary">
            {isImporting ? "Importing…" : `Import ${plural(importCount, "row")}`}
          </Button>
        </>,
        pager
      )}
      <div className="grid min-h-0 flex-1 grid-rows-2 text-ui md:grid-cols-2 md:grid-rows-1">
        <section aria-labelledby={`${id}-mapping`} className="flex min-h-0 flex-col border-b border-cms-line md:border-b-0 md:border-r">
          <header className={cn(panelHeaderClass, "gap-2")}>
            <h3 className="m-0 text-ui font-semibold" id={`${id}-mapping`}>Field mapping</h3>
            <span className="tabular-nums text-cms-subtle">{mappedCount} of {plural(table.headers.length, "column")} imported</span>
            <span className="ml-auto flex items-center gap-1">
              {hasHeader ? <Button disabled={isImporting} onClick={() => setMapping(autoMapColumns(table.headers, collection))} variant="ghost">Match by name</Button> : null}
              {replaceFile}
              <Button disabled={isImporting || mappedCount === 0} onClick={() => setMapping(clearMapping(collection))} variant="ghost">Clear all</Button>
            </span>
          </header>
          <ScrollArea className="flex min-h-0 flex-1 flex-col" viewportClassName="min-h-0 flex-1">
            <ul aria-label="Columns" className="m-0 list-none p-0">
              {table.headers.map((name, column) => {
                const fieldKey = fieldForColumn(mapping, column);
                const sample = table.rows[current]?.[name] ?? "";
                const fieldLabel = fields.find((field) => field.key === fieldKey)?.label;
                const issue = fieldLabel ? rowIssues.find((item) => item.field === fieldLabel) : undefined;
                return (
                  <li className="grid gap-1.5 border-b border-cms-line px-3 py-2.5" key={name}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", issue ? "bg-cms-danger" : fieldKey ? "bg-cms-success" : "bg-cms-track")} />
                      <span className="truncate font-medium text-cms-text">{name}</span>
                    </span>
                    <span className="grid grid-cols-2 gap-1.5">
                      <span className={cn(inputVariants({ tone: "display" }), "h-control min-w-0", issue && "border-cms-danger")} title={issue ? issue.message : sample}>
                        <span className={cn("truncate", !sample && "text-cms-subtle")}>{sample || "Empty"}</span>
                      </span>
                      <Select
                        ariaLabel={`Field for the ${name} column`}
                        disabled={isImporting}
                        onValueChange={(next) => setMapping((previous) => mapColumn(previous, column, next || null))}
                        options={[
                          { label: "Don’t import", value: "", icon: <Ban aria-hidden="true" className="shrink-0 text-cms-subtle" size={12} /> },
                          ...fields.map((field) => {
                            const from = columnOf(field.key);
                            return {
                              label: field.label,
                              value: field.key,
                              trailing: from && from !== name ? <span className="shrink-0 truncate text-ui text-cms-subtle">from {from}</span> : undefined
                            };
                          })
                        ]}
                        value={fieldKey ?? ""}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        </section>

        <section aria-labelledby={`${id}-row`} className="flex min-h-0 flex-col">
          <header className={cn(panelHeaderClass, "gap-3")}>
            <h3 className="m-0 mr-auto text-ui font-semibold" id={`${id}-row`}>Row preview</h3>
            <span className="tabular-nums text-cms-subtle">CSV row {rowNumber}</span>
            <Toggle checked={isSkipped} disabled={isImporting} label="Skip this row" onChange={setSkip} />
          </header>
          <ScrollArea className="flex min-h-0 flex-1 flex-col" viewportClassName="min-h-0 flex-1">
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
    </section>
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
