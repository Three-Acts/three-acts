import type { CmsField } from "../../cms/types";

export type EditorFieldGroup = { title: string; fields: CmsField[] };

const MEDIA_TYPES = new Set(["asset", "image", "image-gallery", "video", "file"]);
const PUBLISHING_KEYS = new Set(["author", "category", "tags", "publishedAt", "readingTime", "featured", "sortOrder"]);

/** Group by the task a field serves while keeping registry order in each group. */
export function groupEditorFields(fields: CmsField[], editable: boolean): EditorFieldGroup[] {
  if (!editable) return fields.length ? [{ title: "Details", fields }] : [];

  const groups: EditorFieldGroup[] = [
    { title: "Content", fields: [] },
    { title: "Media", fields: [] },
    { title: "Publishing", fields: [] },
    { title: "Search and sharing", fields: [] }
  ];

  for (const field of fields) {
    const group = /^(seo|meta|og|search|canonical|schema)/.test(field.key)
      ? 3
      : MEDIA_TYPES.has(field.type)
        ? 1
        : PUBLISHING_KEYS.has(field.key) ? 2 : 0;
    groups[group].fields.push(field);
  }

  return groups.filter((group) => group.fields.length > 0);
}
