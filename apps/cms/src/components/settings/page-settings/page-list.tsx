import { cn } from "@three-acts/utils";
import type { CmsRecord } from "../../../cms/types";
import { columnHeaderClass, currentRowBarClass, insetFocusRing, PanelHeader, ScrollArea, StatusBadge, statusSummary, Tooltip } from "../../atoms";
import { text } from "./seo";

type PageListProps = {
  isLoading: boolean;
  onSelect: (pageId: string) => void;
  pages: CmsRecord[];
  selectedId: string | null;
  showStatus: boolean;
  title: string;
};

/** Left pane: the predefined static pages, identified by name. */
export function PageList({ isLoading, onSelect, pages, selectedId, showStatus, title }: PageListProps) {
  return (
    <section aria-label={title} className="flex min-h-0 w-pane shrink-0 flex-col border-r border-cms-line-strong">
      <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader className="justify-between">
        <h1 className="min-w-0 flex-1 truncate text-title font-semibold text-cms-text">{title}</h1>
      </PanelHeader>
      <div className={cn(columnHeaderClass, "flex justify-between px-3")}>
        <span>Static pages</span>
        {showStatus ? <span>Status</span> : null}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {isLoading ? <p className="m-0 px-3 py-3 text-ui text-cms-subtle">Loading pages…</p> : null}
        {!isLoading && pages.length === 0 ? (
          <p className="m-0 px-3 py-3 text-ui leading-5 text-cms-subtle">No pages yet. Add one for each static route the site renders.</p>
        ) : null}
        {pages.map((page) => {
          const selected = page.id === selectedId;
          const name = text(page.values, "pageName") || "Untitled page";
          const summary = statusSummary(page.publishStatus, Boolean(page.liveValues));
          const row = (
            <button
              aria-current={selected ? "true" : undefined}
              className={cn(
                "relative grid min-h-9 w-full grid-cols-fill-auto items-center gap-2 border-b border-cms-line px-3 py-1 text-left transition-colors",
                selected ? cn("bg-cms-raised", currentRowBarClass) : "hover:bg-cms-surface",
                insetFocusRing
              )}
              key={page.id}
              onClick={() => onSelect(page.id)}
              type="button"
            >
              <span className={cn("min-w-0 truncate text-ui", selected ? "font-medium text-cms-text" : "text-cms-muted")}>{name}</span>
              {showStatus ? (
                <>
                  <StatusBadge compact live={Boolean(page.liveValues)} status={page.publishStatus} />
                  <span className="sr-only">, {summary}</span>
                </>
              ) : null}
            </button>
          );
          // Same encoding as the record list pane: the compact badge, with the
          // full status in a tooltip that keyboard focus reveals too.
          return showStatus ? <Tooltip content={summary} key={page.id} side="right">{row}</Tooltip> : row;
        })}
      </ScrollArea>
      </div>
    </section>
  );
}
