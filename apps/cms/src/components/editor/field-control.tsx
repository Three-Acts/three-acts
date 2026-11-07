import { lazy, Suspense } from "react";
import { Calculator, ExternalLink, Link2, Lock, TriangleAlert } from "lucide-react";
import type { ReferenceUse } from "@three-acts/cms-schema";
import { cn } from "@three-acts/utils";
import type {
  AssetField,
  CmsField,
  CmsRecordValue,
  FileField,
  ImageField,
  ImageGalleryField,
  LinkField,
  SelectField,
  SlugField,
  VideoField
} from "../../cms/types";
import { isComputedField, isReadOnlyField, moveImageItem, parseImageGallery, parseImageValue, serializeImageGallery, serializeImageValue } from "../../cms/types";
import { focusRing, FormField, Input, inputVariants, Select, Textarea, Tooltip } from "../atoms";
import { AssetControl, FileControl, ImageControl, ImageGalleryControl, NumberInput, TagInput, Toggle, VideoControl } from "../atoms/editor";
import { formatDateTime, fromDateTimeLocal, toDateTimeLocal } from "../../lib/format";
import { LinkControl } from "../atoms/link-control";
import { RichTextSkeleton } from "../rich-text/rich-text-skeleton";
import { ReferenceControl } from "./reference-control";
import { StructuredControl } from "./structured-control";
import { describeReferenceCount } from "../../lib/reference-uses";

const MarkdownControl = lazy(() => import("./markdown-control").then(module => ({ default: module.MarkdownControl })));

const READ_ONLY_FIELD_HINT = "Set by the site";
const CodeEditor = lazy(() => import("../atoms/code-editor").then((module) => ({ default: module.CodeEditor })));
// TipTap is its own chunk: only records with a rich-text field load it.
const RichTextEditor = lazy(() => import("../rich-text/rich-text-editor"));

export type FieldControlProps = {
  collectionId?: string;
  schemaPath?: string;
  referenceExcludedIds?: string[];
  field: CmsField;
  /** The collection's fields, used to name the source of a computed field. Optional. */
  fields?: readonly CmsField[];
  onAssetUpload: (field: AssetField | ImageField | VideoField | FileField | LinkField, file: File) => void;
  onGalleryUpload: (field: ImageGalleryField, files: File[]) => void;
  onGalleryItemUpload: (field: ImageGalleryField, index: number, file: File) => void;
  onUpdateValue: (fieldKey: string, value: CmsRecordValue) => void;
  /** Render the value as a plain display instead of an editable control. */
  readOnly?: boolean;
  /** This field's working value. */
  value: CmsRecordValue;
  /** This field's value in the live snapshot; omitted when the record has no live version. */
  liveValue?: CmsRecordValue;
  /** The record's id: control ids, and the fallback shown by an empty read-only id field. */
  recordId: string;
  uploadingField: string | null;
  /** A message for this field from outside the control (e.g. the API refused to queue the record). */
  error?: string;
  /** Slug fields: the value is still generated from the title (record never live, slug not edited by hand). */
  slugFromTitle?: boolean;
  /** Slug fields: records in other collections pointing at the saved slug — it can't change while they do. */
  references?: readonly ReferenceUse[];
  /** Opens one of `references` (to point it elsewhere first). */
  onOpenReference?: (use: ReferenceUse) => void;
};

function readOnlyDisplay(field: CmsField, value: CmsRecordValue): string {
  if (field.type === "boolean") {
    return value ? "Yes" : "No";
  }

  if (field.type === "datetime") {
    return value ? formatDateTime(String(value)) : "—";
  }

  if (field.type === "number") {
    if (value === "" || value === null || value === undefined) {
      return "—";
    }
    const parsed = Number(value);
    return Number.isNaN(parsed) ? String(value) : parsed.toLocaleString();
  }

  if (field.type === "select") {
    const selectField = field as SelectField;
    const match = selectField.options.find((option) => option.value === String(value ?? ""));
    return match?.label ?? (String(value ?? "") || "—");
  }

  return String(value ?? "") || "—";
}

type FieldFormat = "json" | "json-ld" | "rich-text" | "tags";

/** Registry height hint for textarea and rich-text fields (see `PrimitiveField.size`). */
function fieldSize(field: CmsField): "compact" | "long" {
  return (field as { size?: "compact" | "long" }).size ?? "compact";
}

/** `text`/`textarea` fields are the only ones carrying `format`; every other field type has none. */
function fieldFormat(field: CmsField): FieldFormat | undefined {
  return (field as { format?: FieldFormat }).format;
}

/** "Calculated from Body when saved" for a computed field; "Set by the site" for every other read-only field. */
function readOnlyHint(field: CmsField, fields: readonly CmsField[] | undefined): string {
  if (!isComputedField(field) || !("computed" in field) || !field.computed) {
    return READ_ONLY_FIELD_HINT;
  }
  const source = field.computed.from;
  const label = fields?.find((candidate) => candidate.key === source)?.label ?? source.charAt(0).toUpperCase() + source.slice(1);
  return `Calculated from ${label} when saved`;
}

function isCodeFormat(field: CmsField): boolean {
  const format = fieldFormat(field);
  return format === "json" || format === "json-ld";
}

/** Pretty-prints a stored JSON string for read-only display; falls back to the raw text when it doesn't parse. */
function formatJsonDisplay(value: CmsRecordValue): string {
  const text = value === null || value === undefined ? "" : String(value);

  if (!text.trim()) {
    return "";
  }

  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function toNumberValue(value: CmsRecordValue): number | null {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function FieldControl(props: FieldControlProps) {
  const { error, field, fields, liveValue, onAssetUpload, onGalleryUpload, onGalleryItemUpload, onOpenReference, onUpdateValue, readOnly, recordId, references, slugFromTitle, uploadingField, value: storedValue } = props;
  const value = storedValue ?? "";
  // Non-Base UI controls (uploads and CodeMirror) need explicit associations.
  const uploadId = `${recordId}-${field.key}`;
  // A field can be read-only either because the whole collection is
  // (`readOnly`, e.g. form submissions) or because this specific field is
  // (`isReadOnlyField`, e.g. an order's total — editors may still change its
  // status even though the money fields are set by checkout).
  const fieldReadOnly = readOnly || isReadOnlyField(field);

  if (field.cardinality === "multiple" || field.type === "object") return <StructuredControl {...props} readOnly={fieldReadOnly} />;
  if (field.type === "reference") return <ReferenceControl error={error} excludedIds={props.referenceExcludedIds} field={field} value={String(value)} onChange={next => onUpdateValue(field.key, next)} readOnly={fieldReadOnly} />;
  if (field.type === "markdown") return <Suspense fallback={<RichTextSkeleton />}><MarkdownControl error={error} field={field} value={String(value)} onChange={next => onUpdateValue(field.key, next)} readOnly={fieldReadOnly} /></Suspense>;

  if (field.type === "link") {
    return <LinkControl field={field} inputId={uploadId} isUploading={uploadingField === field.key} onChange={(next) => onUpdateValue(field.key, next)} onFile={(file) => onAssetUpload(field, file)} readOnly={fieldReadOnly} value={String(value)} />;
  }

  if (field.type === "image" || field.type === "image-gallery") {
    // Image controls render their own read-only state (card with alt text, no
    // inputs), so they branch before the generic read-only display — a JSON
    // string would be meaningless there.
    const isGallery = field.type === "image-gallery";
    const galleryField = field as ImageGalleryField;
    const imageField = field as ImageField;

    return (
      <FormField
        error={error}
        description={field.helpText}
        label={field.label}
        required={fieldReadOnly ? undefined : field.required}
      >
        {isGallery ? (
          <ImageGalleryControl
            field={galleryField}
            inputIdBase={uploadId}
            isUploading={uploadingField === field.key}
            onAddFiles={(files) => onGalleryUpload(galleryField, files)}
            onAltChange={(index, alt) => {
              const items = parseImageGallery(storedValue);
              if (items[index]) {
                const next = [...items];
                next[index] = { ...next[index], alt };
                onUpdateValue(field.key, serializeImageGallery(next));
              }
            }}
            onRemoveItem={(index) => {
              const items = parseImageGallery(storedValue);
              onUpdateValue(field.key, serializeImageGallery(items.filter((_, itemIndex) => itemIndex !== index)));
            }}
            onReorder={(fromIndex, toIndex) =>
              onUpdateValue(field.key, serializeImageGallery(moveImageItem(parseImageGallery(storedValue), fromIndex, toIndex)))
            }
            onReplaceItem={(index, file) => onGalleryItemUpload(galleryField, index, file)}
            readOnly={fieldReadOnly}
            value={String(value ?? "")}
          />
        ) : (
          <ImageControl
            field={imageField}
            inputId={uploadId}
            isUploading={uploadingField === field.key}
            onAltChange={(alt) => {
              const current = parseImageValue(storedValue);
              onUpdateValue(field.key, current ? serializeImageValue({ ...current, alt }) : "");
            }}
            onClear={() => onUpdateValue(field.key, "")}
            onFile={(file) => onAssetUpload(imageField, file)}
            readOnly={fieldReadOnly}
            value={String(value ?? "")}
          />
        )}
      </FormField>
    );
  }

  if (field.type === "video" || field.type === "file") {
    // Video/file controls render their own read-only state (icon tile with
    // an open link, no inputs), so they branch before the generic read-only
    // display — a JSON string would be meaningless there.
    const isVideo = field.type === "video";
    const videoField = field as VideoField;
    const fileField = field as FileField;

    return (
      <FormField
        error={error}
        description={field.helpText}
        label={field.label}
        required={fieldReadOnly ? undefined : field.required}
      >
        {isVideo ? (
          <VideoControl
            field={videoField}
            inputId={uploadId}
            isUploading={uploadingField === field.key}
            onClear={() => onUpdateValue(field.key, "")}
            onFile={(file) => onAssetUpload(videoField, file)}
            readOnly={fieldReadOnly}
            value={String(value ?? "")}
          />
        ) : (
          <FileControl
            field={fileField}
            inputId={uploadId}
            isUploading={uploadingField === field.key}
            onClear={() => onUpdateValue(field.key, "")}
            onFile={(file) => onAssetUpload(fileField, file)}
            readOnly={fieldReadOnly}
            value={String(value ?? "")}
          />
        )}
      </FormField>
    );
  }

  if (field.type === "asset") {
    return (
      <FormField error={error} description={field.helpText} label={field.label} required={fieldReadOnly ? undefined : field.required}>
        <AssetControl
          accept={field.accept}
          inputId={uploadId}
          isUploading={uploadingField === field.key}
          label={field.label}
          onClear={() => onUpdateValue(field.key, "")}
          onFile={(file) => onAssetUpload(field, file)}
          readOnly={fieldReadOnly}
          value={String(value)}
        />
      </FormField>
    );
  }

  if (isCodeFormat(field)) {
    const labelId = `${uploadId}-label`;
    const descriptionId = `${uploadId}-description`;
    return (
      <FormField
        error={error}
        description={field.helpText}
        descriptionId={descriptionId}
        htmlFor={uploadId}
        label={field.label}
        labelId={labelId}
        required={fieldReadOnly ? undefined : field.required}
      >
        <Suspense fallback={<div className="grid min-h-45 place-items-center rounded-cms border border-cms-line-strong text-ui text-cms-muted" role="status">Loading code editor…</div>}>
          <CodeEditor
            describedBy={field.helpText ? descriptionId : undefined}
            id={uploadId}
            key={uploadId}
            labelledBy={labelId}
            onChange={(next) => onUpdateValue(field.key, next)}
            readOnly={fieldReadOnly}
            required={field.required}
            value={fieldReadOnly ? formatJsonDisplay(value) : String(value)}
          />
        </Suspense>
      </FormField>
    );
  }

  if (fieldFormat(field) === "rich-text") {
    const labelId = `${uploadId}-label`;
    const descriptionId = `${uploadId}-description`;
    const compact = fieldSize(field) !== "long";
    return (
      <FormField error={error} description={field.helpText} descriptionId={descriptionId} label={field.label} labelId={labelId} required={fieldReadOnly ? undefined : field.required}>
        <Suspense fallback={<RichTextSkeleton compact={compact} readOnly={fieldReadOnly} />}>
          <RichTextEditor
            compact={compact}
            describedBy={field.helpText ? descriptionId : undefined}
            id={uploadId}
            key={uploadId}
            labelledBy={labelId}
            onChange={(next) => onUpdateValue(field.key, next)}
            readOnly={fieldReadOnly}
            required={field.required}
            value={String(value ?? "")}
          />
        </Suspense>
      </FormField>
    );
  }

  if (fieldFormat(field) === "tags") {
    return (
      <FormField error={error} description={field.helpText} label={field.label} required={fieldReadOnly ? undefined : field.required}>
        <TagInput onChange={(next) => onUpdateValue(field.key, next)} readOnly={fieldReadOnly} required={field.required} value={String(value ?? "")} />
      </FormField>
    );
  }

  if (fieldReadOnly) {
    // A required marker is meaningless when nothing can be edited.
    // Only an identifier-shaped `readonly`-type field (key contains "id")
    // should fall back to the record id when empty; any other read-only
    // field just reads as empty.
    const isIdField = field.type === "readonly" && /id/i.test(field.key);
    const shown = value || (isIdField ? recordId : "");
    const hint = readOnlyHint(field, fields);
    const HintIcon = isComputedField(field) ? Calculator : Lock;

    return (
      <FormField error={error} description={field.helpText} label={field.label}>
        <div className="relative">
          <div
            className={cn(
              inputVariants({ tone: "display" }),
              // Room for the trailing hint icon inside the control.
              "min-w-0 whitespace-pre-wrap pr-8",
              field.type === "textarea" && "min-h-13 items-start py-1.5",
              // Mono is for identifiers, not for every read-only value — a
              // `readonly` field can just as easily hold a person's name.
              shown === recordId && "font-mono tabular-nums"
            )}
          >
            {readOnlyDisplay(field, shown)}
          </div>
          <Tooltip content={hint} side="left">
            {/* Inset in the control's trailing slot, centred on its first line. */}
            <span className={cn("absolute right-2.5 inline-flex items-center text-cms-subtle", field.type === "textarea" ? "top-2.5" : "top-1/2 -translate-y-1/2")}>
              <HintIcon aria-hidden="true" size={12} />
              <span className="sr-only">{hint}</span>
            </span>
          </Tooltip>
        </div>
      </FormField>
    );
  }

  if (field.type === "text" && field.reference) {
    return <ReferenceControl error={error} field={{ ...field, reference: field.reference }} onChange={(next) => onUpdateValue(field.key, next)} value={String(value)} />;
  }

  if (field.type === "textarea") {
    return (
      <FormField error={error} description={field.helpText} label={field.label} required={field.required}>
        <Textarea
          className={cn("resize-y", fieldSize(field) === "long" ? "min-h-72" : "min-h-22")}
          onChange={(event) => onUpdateValue(field.key, event.target.value)}
          required={field.required}
          value={String(value)}
        />
      </FormField>
    );
  }

  if (field.type === "boolean") {
    return (
      <FormField error={error} description={field.helpText} label={field.label} required={field.required}>
        <Toggle checked={Boolean(value)} onChange={(checked) => onUpdateValue(field.key, checked)} />
      </FormField>
    );
  }

  if (field.type === "number") {
    return (
      <FormField error={error} description={field.helpText} label={field.label} required={field.required}>
        <NumberInput onValueChange={(next) => onUpdateValue(field.key, next)} required={field.required} value={toNumberValue(value)} />
      </FormField>
    );
  }

  if (field.type === "select") {
    const selectField = field as SelectField;

    return (
      <FormField error={error} description={field.helpText} label={field.label} required={field.required}>
        <Select
          onValueChange={(next) => onUpdateValue(field.key, next)}
          options={[{ label: "Select…", value: "" }, ...selectField.options]}
          value={String(value)}
        />
      </FormField>
    );
  }

  if (field.type === "slug") {
    const slugField = field as SlugField;
    const liveSlug = liveValue;
    const liveSlugChanged = typeof liveSlug === "string" && liveSlug !== "" && liveSlug !== String(value);
    const lockedByReferences = Boolean(references?.length);
    const helpId = `${uploadId}-help`;
    const referenceUsesId = `${uploadId}-reference-uses`;
    const slugLabel = lockedByReferences ? <>{field.label}<Lock aria-hidden="true" className="text-cms-subtle" size={12} /></> : field.label;

    return (
      <FormField descriptionId={field.helpText ? helpId : undefined} error={error} description={field.helpText} label={slugLabel} required={field.required}>
        <Input
          aria-describedby={[field.helpText ? helpId : null, lockedByReferences ? referenceUsesId : null].filter(Boolean).join(" ") || undefined}
          onChange={(event) => onUpdateValue(field.key, event.target.value)}
          readOnly={fieldReadOnly || lockedByReferences}
          required={field.required}
          value={String(value)}
        />
        {slugFromTitle && String(value) !== "" ? <p className="m-0 text-ui text-cms-subtle">Generated from the title — edit to override.</p> : null}
        {references?.length ? <ReferenceUsesNote id={referenceUsesId} onOpen={onOpenReference} uses={references} /> : null}
        {liveSlugChanged ? (
          // Static text (it names the live URL, not the one being typed) so it is announced once.
          <div className="flex items-start gap-2 rounded-cms border border-cms-line-strong bg-cms-raised px-2.5 py-2 text-ui text-cms-text" role="status">
            <TriangleAlert aria-hidden="true" className="mt-0.5 shrink-0 text-cms-draft" size={13} />
            <p className="m-0 min-w-0">
              This is live at <span className="break-all font-mono text-cms-muted">{slugField.urlPrefix ?? ""}{liveSlug}</span>. Publishing a new slug changes the live URL, and existing links to the old one will break. After publishing, add a redirect from the old path under Site → Redirects.
            </p>
          </div>
        ) : null}
        {slugField.urlPrefix ? (
          <div className="flex min-h-6 items-center gap-1.5 overflow-hidden rounded-cms bg-cms-surface px-2 font-mono text-ui text-cms-subtle">
            <ExternalLink size={12} aria-hidden="true" />
            {/* Prefix and slug are one URL, so they must not be split by a gap. */}
            <span className="truncate">
              {slugField.urlPrefix}
              <span className="text-cms-muted">{String(value)}</span>
            </span>
          </div>
        ) : null}
      </FormField>
    );
  }

  return (
    <FormField error={error} description={field.helpText} label={field.label} required={field.required}>
      <Input
        onChange={(event) =>
          onUpdateValue(field.key, field.type === "datetime" ? fromDateTimeLocal(event.target.value) : event.target.value)
        }
        required={field.required}
        type={field.type === "datetime" ? "datetime-local" : "text"}
        value={field.type === "datetime" ? toDateTimeLocal(String(value ?? "")) : String(value)}
      />
    </FormField>
  );
}

const SHOWN_USES = 5;

/** "Used by 4 articles — the slug can't change while they point at it", with the records to open. */
function ReferenceUsesNote({ id, onOpen, uses }: { id: string; onOpen?: (use: ReferenceUse) => void; uses: readonly ReferenceUse[] }) {
  const shown = uses.slice(0, SHOWN_USES);
  return (
    <div className="grid gap-1.5 rounded-cms border border-cms-line-strong bg-cms-raised px-2.5 py-2 text-ui text-cms-text" data-reference-uses="" id={id}>
      <p className="m-0 flex items-start gap-2">
        <Link2 aria-hidden="true" className="mt-0.5 shrink-0 text-cms-muted" size={13} />
        <span className="min-w-0">Used by {describeReferenceCount([...uses])} — the slug can't change while they point at it.</span>
      </p>
      <ul aria-label="Records using this slug" className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 pl-5">
        {shown.map((use) => (
          <li className="min-w-0" key={`${use.collectionId}:${use.id}`}>
            {onOpen ? (
              <button
                className={cn("max-w-full truncate rounded-cms-sm text-left font-medium underline decoration-cms-muted underline-offset-2 hover:decoration-cms-text", focusRing)}
                onClick={() => onOpen(use)}
                type="button"
              >
                {use.title}
              </button>
            ) : (
              <span className="text-cms-muted">{use.title}</span>
            )}
          </li>
        ))}
        {uses.length > SHOWN_USES ? <li className="text-cms-subtle">and {uses.length - SHOWN_USES} more</li> : null}
      </ul>
    </div>
  );
}
