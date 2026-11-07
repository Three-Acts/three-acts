import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import type { AssetField, CmsRecordValue, FileField, ImageField, ImageGalleryField, ImageValue, LinkField, VideoField } from "../cms/types";
import { parseImageGallery, parseImageValue, parseLinkValue, serializeFileValue, serializeImageGallery, serializeImageValue, serializeLinkValue, serializeVideoValue } from "../cms/types";
import { Button, FormField, Logo, rememberAssetMeta, TooltipProvider, focusRing } from "../components/atoms";
import { Toggle } from "../components/atoms/editor";
import { FieldControl } from "../components/editor/field-control";
import { getImageDimensions } from "../lib/image-dimensions";
import { createEmptyRecord, createSampleRecord, fieldGroups } from "./field-controls/fixtures";

type UploadField = AssetField | ImageField | VideoField | FileField | LinkField;
const exampleCount = fieldGroups.reduce((count, group) => count + group.fields.length, 0);
const fieldTypeCount = new Set(fieldGroups.flatMap((group) => group.fields.map((field) => field.type))).size;

export function FieldControlsPage() {
  const [record, setRecord] = useState(createSampleRecord);
  const [readOnly, setReadOnly] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const objectUrls = useRef(new Set<string>());
  const revision = useRef(0);

  useEffect(() => {
    const urls = objectUrls.current;
    const previousTitle = document.title;
    document.title = "Field controls · Three Acts CMS";
    return () => {
      document.title = previousTitle;
      revision.current += 1;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function updateValue(key: string, value: CmsRecordValue) {
    setRecord((current) => ({ ...current, values: { ...current.values, [key]: value } }));
  }

  function loadValues(empty = false) {
    revision.current += 1;
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrls.current.clear();
    setUploadingField(null);
    setError(null);
    setRecord(empty ? createEmptyRecord() : createSampleRecord());
  }

  function localUrl(file: File) {
    const url = URL.createObjectURL(file);
    objectUrls.current.add(url);
    rememberAssetMeta(url, { fileName: file.name, size: file.size });
    return url;
  }

  async function localImage(file: File): Promise<ImageValue> {
    const dimensions = await getImageDimensions(file);
    return { src: localUrl(file), fileName: file.name, size: file.size, ...(dimensions ?? {}) };
  }

  async function uploadAsset(field: UploadField, file: File) {
    const currentRevision = revision.current;
    setUploadingField(field.key);
    setError(null);
    try {
      const dimensions = field.type === "image" ? await getImageDimensions(file) : null;
      if (currentRevision !== revision.current) return;
      const src = localUrl(file);
      setRecord((current) => {
        const media = { src, fileName: file.name, size: file.size, contentType: file.type };
        const value = field.type === "image"
          ? serializeImageValue({ ...media, ...(dimensions ?? {}), alt: parseImageValue(current.values[field.key])?.alt })
          : field.type === "video" ? serializeVideoValue(media)
          : field.type === "file" ? serializeFileValue(media)
          : field.type === "link" ? serializeLinkValue({ type: "file", href: src, target: parseLinkValue(current.values[field.key])?.target ?? "_self", fileName: file.name, size: file.size, contentType: file.type })
          : src;
        return { ...current, values: { ...current.values, [field.key]: value } };
      });
    } catch {
      setError("Unable to open this file. Try another file.");
    } finally {
      if (currentRevision === revision.current) setUploadingField(null);
    }
  }

  async function uploadGallery(field: ImageGalleryField, files: File[], replaceIndex?: number) {
    const currentRevision = revision.current;
    setUploadingField(field.key);
    setError(null);
    try {
      const images = await Promise.all(files.map(localImage));
      if (currentRevision !== revision.current) {
        images.forEach((image) => {
          URL.revokeObjectURL(image.src);
          objectUrls.current.delete(image.src);
        });
        return;
      }
      setRecord((current) => {
        const items = parseImageGallery(current.values[field.key]);
        if (replaceIndex !== undefined) {
          if (!items[replaceIndex] || !images[0]) return current;
          items[replaceIndex] = { ...images[0], alt: items[replaceIndex].alt };
        } else {
          items.push(...images);
        }
        return { ...current, values: { ...current.values, [field.key]: serializeImageGallery(items.slice(0, field.maxItems)) } };
      });
    } catch {
      setError("Unable to open these images. Try another file.");
    } finally {
      if (currentRevision === revision.current) setUploadingField(null);
    }
  }

  return (
    <TooltipProvider>
      <div className="h-screen overflow-y-auto bg-cms-bg text-cms-text">
        <header className="flex min-h-12 items-center justify-between gap-4 border-b border-cms-line-strong px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="text-ui font-medium">CMS <span className="mx-2 text-cms-subtle">/</span> Field controls</span>
          </div>
          <a className={`inline-flex items-center gap-1.5 rounded-cms text-ui text-cms-muted hover:text-cms-text ${focusRing}`} href="/">
            <ArrowLeft aria-hidden="true" size={13} /> Back to CMS
          </a>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="mb-2 mt-0 text-ui uppercase tracking-label text-cms-subtle">Component test page</p>
              <h1 className="m-0 text-display font-semibold tracking-tight">Field controls</h1>
              <p className="mb-0 mt-2 text-ui-lg text-cms-muted">Try every CMS field. Edits and uploads stay on this page.</p>
            </div>
            <span className="rounded-cms border border-cms-line-strong px-2.5 py-1.5 text-ui text-cms-muted">{fieldTypeCount} field types · {exampleCount} examples</span>
          </div>

          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-cms-lg border border-cms-line-strong bg-cms-surface px-4 py-3">
            <div className="flex flex-wrap gap-2">
              <Button disabled={uploadingField !== null} onClick={() => loadValues()} size="md"><RotateCcw aria-hidden="true" size={13} /> Sample values</Button>
              <Button disabled={uploadingField !== null} onClick={() => loadValues(true)} size="md">Empty values</Button>
            </div>
            <FormField className="mb-0" label="Read-only mode">
              <Toggle checked={readOnly} onChange={setReadOnly} />
            </FormField>
          </div>

          {error ? <p className="mb-6 rounded-cms border border-cms-danger-line bg-cms-danger-surface p-3 text-ui text-cms-danger" role="alert">{error}</p> : null}

          <nav aria-label="Field groups" className="mb-8 flex flex-wrap gap-2">
            {fieldGroups.map((group) => (
              <a className={`rounded-cms border border-cms-line-strong px-3 py-1.5 text-ui text-cms-muted hover:bg-cms-surface hover:text-cms-text ${focusRing}`} href={`#${group.id}`} key={group.id}>{group.title}</a>
            ))}
          </nav>

          <div className="grid gap-8">
            {fieldGroups.map((group) => (
              <section aria-labelledby={`${group.id}-title`} className="scroll-mt-6" id={group.id} key={group.id}>
                <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 className="m-0 text-ui-lg font-semibold" id={`${group.id}-title`}>{group.title}</h2>
                  <p className="m-0 text-ui text-cms-subtle">{group.description}</p>
                </div>
                <div className="grid items-start gap-4 md:grid-cols-2">
                  {group.fields.map((field) => (
                    <div className="min-w-0 rounded-cms-lg border border-cms-line-strong p-4" data-field-type={field.type} key={field.key}>
                      <p className="mb-3 mt-0 font-mono text-micro text-cms-subtle">{field.type}{"format" in field && field.format ? ` · ${field.format}` : ""}</p>
                      <FieldControl
                        field={field}
                        onAssetUpload={uploadAsset}
                        onGalleryItemUpload={(galleryField, index, file) => uploadGallery(galleryField, [file], index)}
                        onGalleryUpload={uploadGallery}
                        onUpdateValue={updateValue}
                        liveValue={record.liveValues ? record.liveValues[field.key] : undefined}
                        readOnly={readOnly}
                        recordId={record.id}
                        uploadingField={uploadingField}
                        value={record.values[field.key]}
                      />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </main>
      </div>
    </TooltipProvider>
  );
}
