import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GripVertical, X, Plus } from "lucide-react";
import {
  moveValue,
  parseImageGallery,
  parseImageValue,
  parseMultipleValue,
  parseObjectValue,
  serializeImageGallery,
  type AssetField,
  type CmsField,
  type CmsRecordValue,
  type FileField,
  type ImageField,
  type ImageGalleryField,
  type LinkField,
  type VideoField
} from "../../cms/types";
import { getImageDimensions } from "../../lib/image-dimensions";
import { useCmsBackend } from "../../cms/backend-context";
import { BareIconButton, Button, FormField, rememberAssetMeta } from "../atoms";
import { SortableList } from "../atoms/sortable-list";
import { FieldControl, type FieldControlProps } from "./field-control";

function emptyValue(field: CmsField): CmsRecordValue {
  if (field.type === "object") return JSON.stringify({ id: crypto.randomUUID(), values: {} });
  return field.type === "boolean" ? false : "";
}

function objectIdentity(value: CmsRecordValue): string | undefined {
  try { return parseObjectValue(value)?.id; } catch { return undefined; }
}

function hasValue(value: CmsRecordValue): boolean {
  return value !== "" && value !== null && value !== undefined;
}

function asItems(field: CmsField, value: CmsRecordValue): CmsRecordValue[] {
  if (field.cardinality === "multiple") return parseMultipleValue(value);
  return hasValue(value) ? [value] : [];
}

function parseLiveItems(field: CmsField, value: CmsRecordValue | undefined): CmsRecordValue[] {
  if (value === undefined) return [];
  return asItems(field, value);
}

type UploadField = AssetField | ImageField | VideoField | FileField | LinkField;

export function StructuredControl(props: FieldControlProps) {
  const { collectionId, field, liveValue, onUpdateValue, readOnly, recordId, schemaPath = field.key, value } = props;
  const { storage } = useCmsBackend();
  const [uploadState, setUploadState] = useState<{ recordId: string; busy: boolean; error: string }>({ recordId, busy: false, error: "" });
  const busy = uploadState.recordId === recordId && uploadState.busy;
  const error = uploadState.recordId === recordId ? uploadState.error : "";
  const scopeRef = useRef({ recordId, active: true });
  const latestRef = useRef({ recordId, value });
  const pendingFocus = useRef<string | null>(null);
  const actionRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const addRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    latestRef.current = { recordId, value };
  }, [recordId, value]);

  useLayoutEffect(() => {
    const scope = { recordId, active: true };
    scopeRef.current = scope;
    return () => { scope.active = false; };
  }, [recordId]);

  const { items, liveItems, parseError } = useMemo(() => {
    try {
      return { items: asItems(field, value), liveItems: parseLiveItems(field, liveValue), parseError: "" };
    } catch (cause) {
      return { items: [] as CmsRecordValue[], liveItems: [] as CmsRecordValue[], parseError: cause instanceof Error ? cause.message : String(cause) };
    }
  }, [field, liveValue, value]);

  const multiple = field.cardinality === "multiple";
  const isObject = field.type === "object";
  const itemField = multiple ? { ...field, cardinality: "single" as const, required: field.itemRequired } : field;
  const disabled = Boolean(readOnly || busy || parseError);
  const change = (next: CmsRecordValue[]) => {
    onUpdateValue(field.key, multiple ? JSON.stringify(next) : next[0] ?? "");
  };

  useEffect(() => {
    const focusKey = pendingFocus.current;
    if (focusKey === null) return;
    pendingFocus.current = null;
    const frame = requestAnimationFrame(() => {
      if (focusKey === "__add") addRef.current?.focus({ preventScroll: true });
      else actionRefs.current.get(focusKey)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [items]);

  async function upload(uploadField: UploadField, file: File, path: string, previousValue: CmsRecordValue): Promise<CmsRecordValue> {
    if (!collectionId) throw new Error("Collection unavailable for upload.");
    const [result, dimensions] = await Promise.all([
      storage.uploadAsset(collectionId, path, file),
      uploadField.type === "image" ? getImageDimensions(file) : Promise.resolve(null)
    ]);
    if (uploadField.type === "asset") {
      rememberAssetMeta(result.url, { fileName: result.fileName, size: result.size });
      return result.url;
    }
    const metadata = {
      fileName: result.fileName,
      size: result.size,
      contentType: file.type,
      ...(dimensions ?? {}),
      ...(uploadField.type === "image" ? { alt: parseImageValue(previousValue)?.alt } : {})
    };
    return JSON.stringify(uploadField.type === "link"
      ? { type: "file", href: result.url, ...metadata }
      : { src: result.url, ...metadata });
  }

  async function runUpload(task: () => Promise<CmsRecordValue>, commit: (next: CmsRecordValue) => void) {
    const scope = scopeRef.current;
    const source = latestRef.current;
    setUploadState({ recordId: source.recordId, busy: true, error: "" });
    try {
      const next = await task();
      if (scope.active && scopeRef.current === scope && latestRef.current.recordId === source.recordId && latestRef.current.value === source.value) {
        commit(next);
      }
    } catch (cause) {
      if (scope.active && scopeRef.current === scope) setUploadState({ recordId: source.recordId, busy: true, error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      if (scope.active && scopeRef.current === scope) setUploadState((current) => current.recordId === source.recordId ? { ...current, busy: false } : current);
    }
  }

  return (
    <FormField error={props.error} description={field.helpText} label={field.label} required={!readOnly && field.required}>
      {parseError || error ? <p className="m-0 text-ui text-cms-danger" role="alert">{parseError || error}</p> : null}
      {busy ? <p className="m-0 text-ui text-cms-subtle" role="status">Uploading…</p> : null}

      <SortableList items={items} disabled={disabled} getKey={(raw, index) => { const id = isObject ? objectIdentity(raw) : undefined; return id ? `object:${id}` : `position:${index}`; }} onMove={(from, to) => change(moveValue(items, from, to))} renderItem={(raw, index, handleProps) => {
        let object = null;
        if (isObject) {
          try {
            object = parseObjectValue(raw);
          } catch (cause) {
            return <p className="m-0 text-ui text-cms-danger" key={`invalid-${index}`} role="alert">Invalid structured item {index + 1}: {cause instanceof Error ? cause.message : String(cause)}</p>;
          }
          if (!object) return null;
        }

        const identity = object?.id ?? `${recordId}-${field.key}-${index}`;
        const objectList = isObject && multiple;
        let liveObject = null;
        if (object) {
          try { liveObject = liveItems.map(parseObjectValue).find((candidate) => candidate?.id === object?.id) ?? null; }
          catch { /* A corrupt live value must not make the working copy uneditable. */ }
        }
        const children = object
          ? field.type === "object" ? field.fields.map((child) => ({ field: child, value: object!.values[child.key], live: liveObject?.values[child.key] })) : []
          : [{ field: itemField, value: raw, live: liveItems[index] }];

        const removeItem = () => {
          const after = items.filter((_, itemIndex) => itemIndex !== index);
          const focusIndex = index < after.length ? index : after.length - 1;
          const focusIdentity = focusIndex >= 0
            ? (isObject ? objectIdentity(after[focusIndex]) : `${recordId}-${field.key}-${focusIndex}`) ?? "__add"
            : "__add";
          pendingFocus.current = focusIdentity;
          change(after);
        };
        const removeAction = (
          <BareIconButton aria-label={`Remove ${field.label}${multiple ? ` item ${index + 1}` : ""}`} disabled={disabled} onClick={removeItem} ref={(node) => { actionRefs.current.set(identity, node); }}>
            <X aria-hidden="true" size={13} />
          </BareIconButton>
        );

        return (
          <fieldset
            aria-label={`${field.label}${multiple ? ` ${index + 1}` : ""}`}
            className={objectList
              ? "grid min-w-0 w-full gap-2 rounded-cms border border-cms-line-strong bg-cms-surface p-2"
              : "grid min-w-0 gap-2 border-0 border-t border-cms-line p-0 pt-2"}
            disabled={Boolean(readOnly || busy)}
            key={identity}
          >
            <legend className="sr-only">{objectList ? `Item ${index + 1}` : field.label}</legend>
            {objectList ? (
              <div className="flex min-w-0 items-center gap-2 border-b border-cms-line pb-1.5">
                {!readOnly ? <BareIconButton {...handleProps}><GripVertical aria-hidden="true" size={13} /></BareIconButton> : null}
                <span className="min-w-0 flex-1 text-ui font-medium text-cms-text">Item {index + 1}</span>
                {!readOnly ? removeAction : null}
              </div>
            ) : !readOnly ? (
              <div className="flex items-center justify-between gap-2">
                {multiple ? <BareIconButton {...handleProps}><GripVertical aria-hidden="true" size={13} /></BareIconButton> : <span />}
                {removeAction}
              </div>
            ) : null}
            {children.map(({ field: child, value: childValue, live: childLive }) => {
              const path = object ? `${schemaPath}.${child.key}` : schemaPath;
              const itemValue = childValue ?? "";
              const commit = (next: CmsRecordValue) => {
                if (object) {
                  const current = parseObjectValue(raw);
                  if (!current) return;
                  change(items.map((item, itemIndex) => itemIndex === index
                    ? JSON.stringify({ ...current, values: { ...current.values, [child.key]: next } })
                    : item));
                } else {
                  change(items.map((item, itemIndex) => itemIndex === index ? next : item));
                }
              };
              const uploadCurrent = (uploadField: UploadField, file: File) => {
                void runUpload(() => upload(uploadField, file, path, itemValue), commit);
              };
              const childProps: FieldControlProps = {
                ...props,
                // Group validation is displayed once on the owning field.
                error: undefined,
                collectionId,
                schemaPath: path,
                references: undefined,
                slugFromTitle: undefined,
                referenceExcludedIds: field.type === "reference" && multiple ? items.flatMap((item, itemIndex) => {
                  if (itemIndex === index) return [];
                  const siblingValue = object ? parseObjectValue(item)?.values[child.key] : item;
                  return siblingValue ? [String(siblingValue)] : [];
                }) : undefined,
                field: child,
                fields: object && field.type === "object" ? field.fields : props.fields,
                liveValue: childLive,
                onUpdateValue: (_key, next) => commit(next),
                readOnly: Boolean(readOnly || busy),
                recordId: `${recordId}-${identity}`,
                uploadingField: busy ? child.key : null,
                value: childValue ?? "",
                onAssetUpload: (uploadField, file) => uploadCurrent(uploadField, file),
                onGalleryUpload: (_galleryField: ImageGalleryField, files) => {
                  void runUpload(async () => {
                    const additions = await Promise.all(files.map(async (file) =>
                      JSON.parse(String(await upload({ ...child, type: "image" } as ImageField, file, path, itemValue)))
                    ));
                    return serializeImageGallery([...parseImageGallery(itemValue), ...additions]);
                  }, commit);
                },
                onGalleryItemUpload: (_galleryField: ImageGalleryField, itemIndex, file) => {
                  void runUpload(async () => {
                    const gallery = parseImageGallery(itemValue);
                    gallery[itemIndex] = JSON.parse(String(await upload({ ...child, type: "image" } as ImageField, file, path, itemValue)));
                    return serializeImageGallery(gallery);
                  }, commit);
                }
              };
              return <FieldControl key={child.key} {...childProps} />;
            })}

          </fieldset>
        );
      }} />

      {!readOnly && !parseError && (multiple || !items.length) ? (
        <Button
          className="justify-self-start"
          disabled={busy || (field.maxItems !== undefined && items.length >= field.maxItems)}
          onClick={() => {
            const next = emptyValue(itemField);
            const parsed = isObject ? parseObjectValue(next)?.id : `${recordId}-${field.key}-${items.length}`;
            pendingFocus.current = parsed ?? "__add";
            change([...items, next]);
          }}
          ref={addRef}
          type="button"
          variant="normal"
        >
          <Plus aria-hidden="true" size={13} /> Add {field.label}
        </Button>
      ) : null}
    </FormField>
  );
}
