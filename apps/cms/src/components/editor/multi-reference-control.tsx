import { useEffect, useMemo, useRef, useState } from "react";
import { GripVertical, Plus, X } from "lucide-react";
import { moveValue, parseMultipleValue, type CmsRecordValue, type ReferenceField } from "../../cms/types";
import { BareIconButton, Button, FormField } from "../atoms";
import { ReferenceControl } from "./reference-control";
import { SortableList } from "../atoms/sortable-list";

type MultiReferenceControlProps = {
  field: ReferenceField;
  value: CmsRecordValue;
  onChange: (value: string) => void;
  error?: string;
  readOnly?: boolean;
};

function parseIds(value: CmsRecordValue): { ids: string[]; error: string } {
  try {
    const parsed = parseMultipleValue(value);
    if (parsed.some((item) => typeof item !== "string")) {
      return { ids: [], error: "Saved references must be a list of item IDs." };
    }
    return { ids: parsed as string[], error: "" };
  } catch (cause) {
    return { ids: [], error: cause instanceof Error ? cause.message : String(cause) };
  }
}

/** Ordered references are stored as a JSON array of collection record IDs. */
export function MultiReferenceControl({ error, field, onChange, readOnly, value }: MultiReferenceControlProps) {
  const parsed = useMemo(() => parseIds(value), [value]);
  const [adding, setAdding] = useState(false);
  const removeRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const addRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<{ kind: "row"; id: string } | { kind: "add" } | null>(null);
  const ids = parsed.ids;
  const parseError = parsed.error;
  const maximumReached = field.maxItems !== undefined && ids.length >= field.maxItems;

  const update = (next: string[]) => onChange(JSON.stringify(next));
  const multiPickerField: ReferenceField = { ...field, cardinality: "single", required: field.itemRequired };

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    const frame = requestAnimationFrame(() => {
      if (target.kind === "add") addRef.current?.focus({ preventScroll: true });
      else if (target.kind === "row") removeRefs.current.get(target.id)?.focus({ preventScroll: true });
      else addRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [ids, adding]);

  return (
    <FormField description={field.helpText} error={error} label={field.label} required={!readOnly && field.required}>
      {parseError ? <p className="m-0 text-ui text-cms-danger" role="alert">{parseError} The saved value was kept.</p> : null}
      {!parseError ? (
        <>
          <div aria-label={field.label} role="group">
            <SortableList
              disabled={Boolean(readOnly || ids.length < 2)}
              getKey={(id) => id}
              items={ids}
              onMove={(from, to) => update(moveValue(ids, from, to))}
              renderItem={(id, index, handleProps) => (
              <div className="flex min-w-0 items-center gap-1 rounded-cms border border-cms-connection-line bg-cms-connection-surface p-1">
                <BareIconButton {...handleProps} aria-label={`Reorder ${field.label} item ${index + 1}`} className="touch-none text-cms-connection" disabled={Boolean(readOnly || ids.length < 2)}>
                  <GripVertical aria-hidden="true" size={13} />
                </BareIconButton>
                <div className="min-w-0 flex-1">
                  <ReferenceControl
                    excludedIds={ids.filter((_, itemIndex) => itemIndex !== index)}
                    field={multiPickerField}
                    hideLabel
                    onChange={(next) => {
                      if (!next) {
                        const updated = ids.filter((_, itemIndex) => itemIndex !== index);
                        const focusIndex = index < updated.length ? index : updated.length - 1;
                        pendingFocus.current = focusIndex >= 0 ? { kind: "row", id: updated[focusIndex] } : { kind: "add" };
                        update(updated);
                        return;
                      }
                      pendingFocus.current = { kind: "row", id: next };
                      update(ids.map((current, itemIndex) => itemIndex === index ? next : current));
                    }}
                    readOnly={readOnly}
                    value={id}
                  />
                </div>
                  {!readOnly ? (
                  <BareIconButton aria-label={`Remove ${field.label} item ${index + 1}`} className="text-cms-muted hover:text-cms-danger" onClick={() => {
                    const next = ids.filter((_, itemIndex) => itemIndex !== index);
                    const focusIndex = index < next.length ? index : next.length - 1;
                    pendingFocus.current = focusIndex >= 0 ? { kind: "row", id: next[focusIndex] } : { kind: "add" };
                    update(next);
                  }} ref={(node) => { removeRefs.current.set(id, node); }}>
                    <X aria-hidden="true" size={13} />
                  </BareIconButton>
                ) : null}
              </div>
              )}
            />
          </div>

          {!readOnly && !maximumReached ? (
            adding ? (
              <div className="flex min-w-0 items-center gap-1">
                <div className="min-w-0 flex-1">
                  <ReferenceControl
                    excludedIds={ids}
                    field={multiPickerField}
                    hideLabel
                    autoFocus
                    onChange={(next) => {
                      if (next) {
                        const updated = [...ids, next];
                        const atLimit = field.maxItems !== undefined && updated.length >= field.maxItems;
                        pendingFocus.current = atLimit ? { kind: "row", id: next } : { kind: "add" };
                        update(updated);
                      } else pendingFocus.current = { kind: "add" };
                      setAdding(false);
                    }}
                    value=""
                  />
                </div>
                <Button onClick={() => { pendingFocus.current = { kind: "add" }; setAdding(false); }} type="button" variant="normal">Cancel</Button>
              </div>
            ) : (
              <Button className="justify-self-start" onClick={() => setAdding(true)} ref={addRef} type="button" variant="normal">
                <Plus aria-hidden="true" size={13} /> Add {field.label.toLowerCase()}
              </Button>
            )
          ) : null}
        </>
      ) : null}
    </FormField>
  );
}
