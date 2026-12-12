import { previousArticleSlugs } from "@three-acts/sdk/content";
import type { CmsRecordValue } from "../../cms/types";
import { Checkbox } from "../atoms";

type Props = {
  current?: CmsRecordValue;
  next?: CmsRecordValue;
  history: CmsRecordValue;
  onChange: (value: string) => void;
};

/** A choice on the article's own working copy. No separate redirect write or second publish. */
export function ArticleRedirect({ current, next, history, onChange }: Props) {
  if (typeof current !== "string" || !current.trim() || typeof next !== "string" || !next.trim() || current.trim() === next.trim()) return null;
  const old = current.trim();
  const aliases = previousArticleSlugs(history);
  const checked = aliases.includes(old);
  const label = "Redirect the old address on publish";
  return (
    <div className="-mt-2 mb-4 grid min-w-0 gap-1.5 rounded-cms border border-cms-line px-2.5 py-2 text-ui">
      <label className="flex cursor-pointer items-center gap-2 font-medium">
        <Checkbox ariaLabel={label} checked={checked} className="shrink-0" onChange={(enabled) => {
          const selected = enabled ? [...aliases, old] : aliases.filter((item) => item !== old);
          onChange(selected.length ? JSON.stringify(selected) : "");
        }} />
        {label}
      </label>
      <span className="break-all font-mono text-cms-muted">/blog/{old} → /blog/{next.trim()}</span>
      <span className="text-cms-muted" role="status">
        {checked ? "The redirect and article go live together after a successful build." : "Without a redirect, links to the old address may break."}
      </span>
    </div>
  );
}
