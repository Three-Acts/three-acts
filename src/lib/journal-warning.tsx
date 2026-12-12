import type { JournalRebuildFailure } from "../cms/types";
import { sitePath } from "../cms/workspace-paths";
import type { ToastOptions } from "../components/atoms/toast";

/** A successful edit must never offer to repeat the write. Recover on each reader instead. */
export function journalWarning(workspace: string | undefined, readers: JournalRebuildFailure[], action: "publish" | "withdraw"): ToastOptions {
  const sites = readers.filter(({ slug }) => slug);
  return {
    tone: "warning",
    emphasis: "tinted",
    title: action === "withdraw" ? "Removed content may still be public" : "Shared journal rebuild unconfirmed",
    description: sites.length < readers.length
      ? "Source saved the change. Ask your agency to check which sites share this journal and rebuild them."
      : "Source saved the change. Check Publishing on each site below. If it’s out of date, choose Rebuild site and select Production.",
    content: sites.length > 0 && (
      <ul className="m-0 flex list-none flex-col gap-1 p-0 [overflow-wrap:anywhere]">
        {sites.map(({ name, slug }) => (
          <li key={slug}>
            {workspace && slug
              ? <a className="font-medium underline underline-offset-2" href={`${sitePath(workspace, slug)}#settings/publishing`} rel="noopener" target="_blank">{name} · Publishing</a>
              : name}
          </li>
        ))}
      </ul>
    )
  };
}
