import { MarkdownPreview } from "./markdown-preview";
import { FormField, Textarea } from "../atoms";
import type { CmsField } from "../../cms/types";
export function MarkdownControl({ field, value, onChange, readOnly, error }: { field: CmsField; value: string; onChange: (value: string) => void; readOnly?: boolean; error?: string }) {
  return <FormField error={error} label={field.label} description={field.helpText} required={!readOnly && field.required}>
    {!readOnly ? (
      <section aria-label="Markdown source" className="grid min-w-0 gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="m-0 text-ui font-medium text-cms-text">Source</h3>
          <p className="m-0 text-ui text-cms-subtle">Markdown with tables, task lists and strikethrough</p>
        </div>
        <Textarea className="min-h-36 w-full font-mono text-ui leading-5" value={value} onChange={event => onChange(event.target.value)} />
      </section>
    ) : null}
    <section aria-label="Markdown preview" className="grid min-w-0 gap-1.5">
      {!readOnly ? <h3 className="m-0 text-ui font-medium text-cms-text">Preview</h3> : null}
      <MarkdownPreview source={value} />
    </section>
  </FormField>;
}
