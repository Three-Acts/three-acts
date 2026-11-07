import { cn } from "@three-acts/utils";
import { Field } from "@base-ui/react/field";
import type { CmsRecord } from "../../../cms/types";
import { columnHeaderClass, currentRowBarClass, insetFocusRing, PanelHeader, ScrollArea, Select, StatusBadge, StatusGlyph, statusSummary, Tooltip } from "../../atoms";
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
  const mobileOptions = pages.map((page) => ({
    label: showStatus ? `${text(page.values, "pageName") || "Untitled page"} (${statusSummary(page.publishStatus, Boolean(page.liveValues))})` : text(page.values, "pageName") || "Untitled page",
    value: page.id,
    icon: showStatus ? <StatusGlyph status={page.publishStatus} /> : undefined
  }));

  if (!selectedId || pages.length === 0) {
    mobileOptions.unshift({ label: isLoading ? "Loading pages…" : pages.length === 0 ? "No pages available" : "Select a page…", value: "", icon: undefined });
  }

  return (
    <section aria-label={title} className="flex min-h-0 w-full shrink-0 flex-col border-b border-cms-line-strong lg:w-pane lg:border-b-0 lg:border-r">
      {/* Below lg the list collapses to this select, so the page heading moves here (visually hidden). */}
      <h1 className="sr-only lg:hidden">{title}</h1>
      <Field.Root className="grid gap-1.5 px-3 py-2 lg:hidden">
        <Field.Label className="text-ui font-medium text-cms-muted">Page</Field.Label>
        <Select
          disabled={isLoading || pages.length === 0}
          onValueChange={(pageId) => {
            if (pageId) onSelect(pageId);
          }}
          options={mobileOptions}
          value={selectedId ?? ""}
        />
      </Field.Root>
      <div className="hidden min-h-0 flex-1 flex-col lg:flex">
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
