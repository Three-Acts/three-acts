import type { AssetField, CmsCollection, CmsDataAdapter, CmsRecord, FileField, ImageField, ImageGalleryField, ImageValue, VideoField } from "../cms/types";
import { parseFileValue, parseImageGallery, parseImageValue, serializeFileValue, serializeImageGallery, serializeImageValue, serializeVideoValue } from "../cms/types";
import { matchesAccept } from "../components/atoms/file-utils";

/** A file already in the site's Media Library, offered for reuse in compatible fields. */
export type MediaFileOption = {
  id: string;
  /** The asset's name in the Media Library (its title field), else the file name. */
  label: string;
  href: string;
  fileName: string;
  size?: number;
  contentType?: string;
  alt?: string;
  width?: number;
  height?: number;
  sensitive?: boolean;
};

const CONTENT_TYPES: Record<string, string> = {
  avif: "image/avif",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  m4v: "video/x-m4v",
  mov: "video/quicktime",
  mp4: "video/mp4",
  pdf: "application/pdf",
  png: "image/png",
  svg: "image/svg+xml",
  txt: "text/plain",
  webm: "video/webm",
  webp: "image/webp",
  zip: "application/zip"
};

/** The last path segment of a URL, decoded; "" when there is none. */
export function fileNameFromUrl(href: string): string {
  const path = href.split(/[?#]/)[0] ?? "";
  const segment = path.split("/").filter(Boolean).at(-1) ?? "";
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** A best guess at the content type from the file extension, for accept filtering. */
export function contentTypeForFileName(fileName: string): string | undefined {
  const extension = fileName.toLowerCase().split(".").at(-1);
  return extension ? CONTENT_TYPES[extension] : undefined;
}

/** The file stored in one record's upload field, in whichever shape that field keeps it. */
function storedFile(field: CmsCollection["fields"][number], raw: unknown): (ImageValue & { contentType?: string }) | null {
  if (field.type === "image") return parseImageValue(raw);
  if (field.type === "file" || field.type === "video") return parseFileValue(raw);
  if (field.type === "asset") return typeof raw === "string" && raw.trim() ? { src: raw.trim() } : null;
  return null;
}

/**
 * Every uploaded file the Media Library collections hold, one option per
 * distinct URL, sorted by name. Records with no file are skipped.
 */
export function mediaFileOptions(collections: readonly CmsCollection[], recordsByCollection: ReadonlyMap<string, readonly CmsRecord[]>): MediaFileOption[] {
  const options = new Map<string, MediaFileOption>();
  for (const collection of collections) {
    if (collection.settingsView !== "media") continue;
    const uploadFields = collection.fields.filter((field) => field.type === "asset" || field.type === "file" || field.type === "image" || field.type === "video");
    for (const record of recordsByCollection.get(collection.id) ?? []) {
      for (const field of uploadFields) {
        const file = storedFile(field, record.values[field.key]);
        if (!file?.src || options.has(file.src)) continue;
        const { assetName, altText, fileType, fileSize, width, height, sensitive } = record.values;
        const name = typeof assetName === "string" && /\.[a-z0-9]+$/i.test(assetName) ? assetName : "";
        const fileName = file.fileName || name || fileNameFromUrl(file.src) || file.src;
        const storedType = typeof fileType === "string" && fileType.includes("/") ? fileType.toLowerCase() : "";
        const title = collection.titleField ? String(record.values[collection.titleField] ?? "").trim() : "";
        options.set(file.src, {
          id: record.id,
          label: title || fileName,
          href: file.src,
          fileName,
          size: file.size ?? (typeof fileSize === "number" && fileSize > 0 ? fileSize : undefined),
          contentType: file.contentType || storedType || contentTypeForFileName(fileName),
          alt: typeof altText === "string" ? altText : file.alt,
          width: typeof width === "number" && width > 0 ? width : file.width,
          height: typeof height === "number" && height > 0 ? height : file.height,
          sensitive: sensitive === true
        });
        break;
      }
    }
  }
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Whether a Media Library file suits a field's `accept` list (no list accepts everything). */
export function acceptsMediaFile(option: MediaFileOption, accept?: string): boolean {
  return matchesAccept({ name: option.fileName, type: option.contentType ?? "" }, accept);
}

/** Loads the Media Library's files through the data adapter. */
export async function listMediaFiles(data: CmsDataAdapter): Promise<MediaFileOption[]> {
  const collections = (await data.listCollections()).filter((collection) => collection.settingsView === "media");
  const entries = await Promise.all(collections.map(async (collection) => [collection.id, (await data.listRecords(collection.id)).records] as const));
  return mediaFileOptions(collections, new Map(entries));
}

export type ReusableMediaField = AssetField | FileField | VideoField | ImageField | ImageGalleryField;

/** Only URLs returned by the site's public Media Library are eligible. */
export function canPickMedia(field: ReusableMediaField, file: MediaFileOption): boolean {
  if (!acceptsMediaFile(file, field.accept)) return false;
  if (!/^(?:https?:\/\/|\/(?!\/))/.test(file.href) || /[\s\\]/.test(file.href)) return false;
  try {
    const url = new URL(file.href, "https://site.invalid");
    if (url.username || url.password || url.pathname === "/") return false;
  } catch {
    return false;
  }
  if (field.type === "image" || field.type === "image-gallery") return Boolean(file.contentType?.startsWith("image/"));
  if (field.type === "video") return Boolean(file.contentType?.startsWith("video/"));
  return true;
}

/** Produce exactly the same working-value shape as an upload, without copying the stored file. */
export function pickedMediaValue(field: ReusableMediaField, current: string, file: MediaFileOption, index?: number): string {
  if (!canPickMedia(field, file)) return current;
  if (field.type === "asset") return file.href;
  const base = { src: file.href, fileName: file.fileName, size: file.size };
  if (field.type === "file") return serializeFileValue({ ...base, contentType: file.contentType });
  if (field.type === "video") return serializeVideoValue({ ...base, contentType: file.contentType });

  const items = field.type === "image-gallery" ? parseImageGallery(current) : [];
  const previous = field.type === "image" ? parseImageValue(current) : index === undefined ? null : items[index];
  const alt = previous?.src === file.href ? previous.alt ?? file.alt : file.alt;
  const image = { ...base, width: file.width, height: file.height, alt: field.type === "image" && field.altText === false ? undefined : alt };
  if (field.type === "image") return serializeImageValue(image);
  if (index !== undefined) {
    if (!items[index]) return current;
    items[index] = image;
  } else {
    if (field.maxItems !== undefined && items.length >= field.maxItems) return current;
    items.push(image);
  }
  return serializeImageGallery(items);
}

const loaders = new WeakMap<CmsDataAdapter, () => Promise<MediaFileOption[]>>();

/** Coalesce simultaneous reads, scoped to the site's adapter. Reopening always checks for replacements. */
export function mediaFileLoader(data: CmsDataAdapter): () => Promise<MediaFileOption[]> {
  const existing = loaders.get(data);
  if (existing) return existing;
  let pending: Promise<MediaFileOption[]> | undefined;
  const load = () => pending ??= listMediaFiles(data).finally(() => { pending = undefined; });
  loaders.set(data, load);
  return load;
}
