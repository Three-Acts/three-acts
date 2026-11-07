import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link2 } from "lucide-react";
import type { CmsRecord, PrimitiveField, ReferenceField } from "../../cms/types";
import { useCmsBackend } from "../../cms/backend-context";
import { describeCmsError } from "../../cms/errors";
import { Button, FormField, Select, statusShortLabels, statusSummary, Tooltip } from "../atoms";
import { referenceOptions } from "./reference-options";

type ReferenceControlProps = {
  field: (PrimitiveField & { reference: NonNullable<PrimitiveField["reference"]> }) | ReferenceField;
  excludedIds?: string[];
  readOnly?: boolean;
  /** The containing multi-reference field owns the one visible label. */
  hideLabel?: boolean;
  /** Focus the picker when its choices finish loading. */
  autoFocus?: boolean;
  onChange: (value: string) => void;
  value: string;
  /** A message for this field from outside (e.g. the API refused to queue the record): shown inline, trigger marked invalid. */
  error?: string;
};

type ChoiceState = {
  source: string;
  options: Array<{ label: string; value: string; icon?: ReactNode; description?: string }>;
  collectionLabel: string;
  error: string | null;
};

/** A relationship picker backed by the injected CMS adapter, with string storage. */
export function ReferenceControl({ error, field, onChange, value, excludedIds = [], readOnly, hideLabel = false, autoFocus = false }: ReferenceControlProps) {
  const { data } = useCmsBackend();
  const collectionId = field.type === "reference" ? field.collectionId : field.reference.collectionId;
  const valueField = field.type === "reference" ? undefined : field.reference.valueField;
  const source = `${collectionId}:${valueField ?? "$id"}`;
  const [choices, setChoices] = useState<ChoiceState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pickerRef = useRef<HTMLDivElement>(null);
  const autoFocusPending = useRef(autoFocus);

  useEffect(() => {
    let current = true;

    Promise.all([data.listCollections(), data.listRecords(collectionId)])
      .then(([collections, { records }]) => {
        if (!current) return;
        const collection = collections.find((item) => item.id === collectionId);
        if (!collection) throw new Error("This related collection is unavailable.");
        const statuses = new Map<string, { status: CmsRecord["publishStatus"]; live: boolean }>();
        for (const record of records) {
          const target = String(valueField ? record.values[valueField] ?? "" : record.id);
          if (target && !statuses.has(target)) statuses.set(target, { status: record.publishStatus, live: Boolean(record.liveValues) });
        }
        const options = referenceOptions(collection, records, valueField).map((option) => {
          const state = statuses.get(option.value);
          if (!state) return option;
          const summary = statusSummary(state.status, state.live);
          return {
            ...option,
            icon: <Link2 aria-hidden="true" className="shrink-0 text-cms-connection" size={13} />,
            trailing: (
              <span className="inline-flex shrink-0 items-center gap-1.5 text-ui text-cms-muted" title={summary}>
                <span>{statusShortLabels[state.status]}</span>
                {state.live && (state.status === "draft" || state.status === "queued_to_publish") ? (
                  <Tooltip content="A published version is on the site. These changes aren't live until published.">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-cms-success forced-colors:forced-color-adjust-none forced-colors:bg-[Highlight]" />
                  </Tooltip>
                ) : null}
                {state.live && (state.status === "draft" || state.status === "queued_to_publish") ? <span className="sr-only">, live version on the site</span> : null}
              </span>
            )
          };
        });
        setChoices({ source, options, collectionLabel: collection.label, error: null });
      })
      .catch((error: unknown) => {
        if (current) setChoices({ source, options: [], collectionLabel: "Related collection", error: describeCmsError(error) });
      });

    return () => { current = false; };
  }, [collectionId, data, valueField, source, attempt]);

  const state = choices?.source === source ? choices : null;
  const loading = state === null;
  const missing = Boolean(state && !state.error && value && !state.options.some((option) => option.value === value));
  const options = [
    { label: loading ? "Loading choices…" : field.required ? `Select ${field.label.toLowerCase()}…` : "None", value: "" },
    // Keep every target registered with Select while hiding sibling selections.
    // Removing/readding options during a reorder makes Base UI reconcile to
    // the control's original value (often ""), overwriting the moved reference.
    ...(state?.options ?? []).map(option => ({
      ...option,
      hidden: option.value !== value && excludedIds.includes(option.value)
    }))
  ];

  // Preserve legacy/deleted values through loading and failure as well. An
  // unknown choice must never silently become the blank option on save. Once
  // seen, an unknown value stays in the list: removing the selected item in
  // the same render that picks its replacement makes Base UI Select report
  // `null`, which would store an empty reference.
  const [retained, setRetained] = useState<string[]>([]);
  if (value && !options.some((option) => option.value === value) && !retained.includes(value)) {
    setRetained([...retained, value]);
  }
  // This render already includes the current value; the state update above lands next render.
  const unknownValues = value && !retained.includes(value) ? [...retained, value] : retained;
  for (const unknown of unknownValues) {
    if (!options.some((option) => option.value === unknown)) {
      options.push({ label: state && !state.error ? `${unknown} (unavailable)` : unknown, value: unknown });
    }
  }

  useEffect(() => {
    if (!autoFocusPending.current || loading || state?.error) return;
    autoFocusPending.current = false;
    const frame = requestAnimationFrame(() => pickerRef.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [loading, state?.error]);

  return (
    <FormField
      className={hideLabel ? "mb-0 gap-0" : undefined}
      description={hideLabel ? undefined : field.helpText}
      error={error}
      label={hideLabel ? <span className="sr-only">{field.label}</span> : field.label}
      required={!readOnly && field.required}
    >
      <div ref={pickerRef}>
        <Select
          className="border-cms-connection-line bg-cms-connection-surface focus-visible:ring-cms-connection"
          disabled={readOnly || loading || Boolean(state?.error)}
          onValueChange={onChange}
          options={options}
          popupHeader={(
            <div className="flex min-w-0 items-center gap-1.5 text-ui font-medium text-cms-connection">
              <Link2 aria-hidden="true" className="shrink-0" size={12} />
              <span className="truncate">{state?.collectionLabel ?? "Related collection"}</span>
              <span className="shrink-0 text-cms-connection/70">·</span>
              <span className="shrink-0 text-cms-connection/80">Reference target</span>
            </div>
          )}
          value={value}
        />
      </div>
      {loading ? <span className="text-ui text-cms-subtle" role="status">Loading related content…</span> : null}
      {state?.error ? (
        <div className="flex items-start justify-between gap-2">
          <p className="m-0 text-ui text-cms-danger" role="alert">Could not load choices. {state.error}</p>
          <Button onClick={() => { setChoices(null); setAttempt((current) => current + 1); }}>Retry</Button>
        </div>
      ) : null}
      {state && !state.error && state.options.length === 0 ? (
        <p className="m-0 text-ui text-cms-subtle">No related records are available. Add one in the related collection first.</p>
      ) : null}
      {missing ? (
        <p className="m-0 text-ui text-cms-draft">This saved reference is unavailable. Its value has been kept; choose a replacement when ready.</p>
      ) : null}
    </FormField>
  );
}
