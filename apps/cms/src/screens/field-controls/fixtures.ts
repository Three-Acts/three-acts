import type { CmsField, CmsRecord, FieldType } from "../../cms/types";
import { serializeFileValue, serializeImageGallery, serializeImageValue, serializeLinkValue, serializeVideoValue } from "../../cms/types";
import { seedCollections } from "@three-acts/cms-schema/seed";
import coverUrl from "./sample-cover.svg?url&no-inline";
import detailUrl from "./sample-detail.svg?url&no-inline";
import fileUrl from "./sample-notes.txt?url";
import videoUrl from "./sample-video.mp4?url";

const fields = {
  text: { key: "title", label: "Text", type: "text", required: true, helpText: "A short title or single line of content." },
  slug: { key: "slug", label: "Slug", type: "slug", required: true, urlPrefix: "threeacts.dev/journal/", helpText: "The path used in the page URL." },
  textarea: { key: "summary", label: "Textarea", type: "textarea", helpText: "Longer content with line breaks." },
  number: { key: "quantity", label: "Number", type: "number", helpText: "Type a value or use the stepper buttons." },
  boolean: { key: "featured", label: "Boolean", type: "boolean", helpText: "A true or false setting." },
  select: {
    key: "category", label: "Select", type: "select", helpText: "Choose one of the collection’s configured options.",
    options: [{ label: "Design", value: "design" }, { label: "Development", value: "development" }, { label: "Journal", value: "journal" }]
  },
  datetime: { key: "scheduledAt", label: "Date and time", type: "datetime", helpText: "Displayed in your local time zone." },
  link: {
    key: "destination", label: "Link", type: "link", bucket: "demo", accept: ".pdf,.txt,.csv",
    helpText: "Choose where this link goes and how it opens.",
    pages: seedCollections["page-settings"].map((record) => ({ id: record.id, label: String(record.values.pageName), href: String(record.values.pagePath) })),
    collections: [
      { id: "articles", label: "Articles", items: seedCollections.articles.filter((record) => record.liveValues).map((record) => ({ id: record.id, label: String(record.liveValues?.title), href: `/blog/${record.liveValues?.slug}` })) },
      { id: "products", label: "Products", items: seedCollections.products.filter((record) => record.liveValues).map((record) => ({ id: record.id, label: String(record.liveValues?.name), href: `/shop/${record.liveValues?.slug}` })) }
    ],
    sections: [
      { id: "faq-general", label: "FAQ · General", href: "/faq#topic-general" },
      { id: "faq-orders", label: "FAQ · Orders & payment", href: "/faq#topic-orders" },
      { id: "faq-products", label: "FAQ · Products & licensing", href: "/faq#topic-products" }
    ]
  },
  asset: { key: "asset", label: "Asset", type: "asset", bucket: "demo", accept: "image/*", helpText: "An image stored as a simple asset URL." },
  image: { key: "cover", label: "Image", type: "image", bucket: "demo", accept: "image/*", helpText: "An image with its filename, dimensions, and alt text." },
  "image-gallery": {
    key: "gallery", label: "Image gallery", type: "image-gallery", bucket: "demo", accept: "image/*", maxItems: 4,
    helpText: "Up to four images. Drag cards or focus one and use the arrow keys to reorder."
  },
  video: { key: "video", label: "Video", type: "video", bucket: "demo", accept: "video/*", helpText: "An uploaded video with a playback link." },
  file: { key: "attachment", label: "File", type: "file", bucket: "demo", accept: ".txt,.pdf,.csv", helpText: "A downloadable document with file metadata." },
  readonly: { key: "recordId", label: "Read-only", type: "readonly", helpText: "A system value that editors can view." }
// Composite and relationship examples live in the Studio collections.
} satisfies Partial<Record<FieldType, CmsField>>;

export const fieldGroups: Array<{ id: string; title: string; description: string; fields: CmsField[] }> = [
  { id: "content", title: "Text & content", description: "Titles, URLs, and longer text.", fields: [fields.text, fields.slug, fields.textarea] },
  { id: "values", title: "Values & choices", description: "Numbers, options, and scheduling.", fields: [fields.number, fields.boolean, fields.select, fields.datetime] },
  { id: "links", title: "Links & destinations", description: "Web pages, CMS items, contact links, and files.", fields: [fields.link] },
  { id: "media", title: "Images & media", description: "Upload, replace, remove, and reorder local files.", fields: [fields.asset, fields.image, fields["image-gallery"], fields.video, fields.file] },
  {
    id: "structured", title: "Structured & system values", description: "Code-style text and values managed by the site.",
    fields: [
      { key: "metadata", label: "JSON", type: "textarea", format: "json", helpText: "Structured data shown in a monospace editor." },
      { key: "schemaMarkup", label: "JSON-LD", type: "textarea", format: "json-ld", helpText: "Search engine schema markup." },
      fields.readonly
    ]
  }
];

export function createSampleRecord(): CmsRecord {
  return {
    id: "field-demo-001",
    publishStatus: "draft",
    createdAt: "2026-10-29T08:00:00.000Z",
    modifiedAt: "2026-10-29T08:00:00.000Z",
    values: {
      title: "A place for the next idea",
      slug: "a-place-for-the-next-idea",
      summary: "A good field gets out of the way.\nTry editing these examples to see each control in action.",
      quantity: 24,
      featured: true,
      category: "design",
      scheduledAt: "2026-10-29T08:30:00.000Z",
      destination: serializeLinkValue({ type: "url", href: "https://example.com", target: "_self" }),
      asset: coverUrl,
      cover: serializeImageValue({ src: coverUrl, fileName: "sample-cover.svg", width: 640, height: 400, alt: "A blue circle and arch on a warm background" }),
      gallery: serializeImageGallery([
        { src: coverUrl, fileName: "sample-cover.svg", width: 640, height: 400, alt: "Blue geometric shapes" },
        { src: detailUrl, fileName: "sample-detail.svg", width: 640, height: 400, alt: "Orange geometric shapes" }
      ]),
      video: serializeVideoValue({ src: videoUrl, fileName: "sample-video.mp4", contentType: "video/mp4" }),
      attachment: serializeFileValue({ src: fileUrl, fileName: "sample-notes.txt", contentType: "text/plain" }),
      metadata: JSON.stringify({ category: "design", featured: true, readingTime: 5 }, null, 2),
      schemaMarkup: JSON.stringify({ "@context": "https://schema.org", "@type": "Article", headline: "A place for the next idea" }, null, 2)
    }
  };
}

export function createEmptyRecord(): CmsRecord {
  return { ...createSampleRecord(), values: {} };
}
