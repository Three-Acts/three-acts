import type { ReactNode } from "react";
import { cn } from "@three-acts/utils";
import { eyebrowClass, focusRing, forcedCurrentClass, PanelHeader, ScrollArea } from "../atoms";

/**
 * The second column of a site, next to the rail: one per area (CMS
 * collections, Pages, Ecommerce, Settings…). A header, then rows, optionally in
 * titled groups.
 *
 *   <SitePanel.Root title="Collections">
 *     <SitePanel.Group title="Content">
 *       <SitePanel.Item active count={40} onSelect={…}>Articles</SitePanel.Item>
 *     </SitePanel.Group>
 *   </SitePanel.Root>
 */
export function Root({ children, label, title }: { children: ReactNode; label?: string; title: string }) {
  return (
    <aside aria-label={label ?? title} className="flex w-pane shrink-0 flex-col border-r border-cms-line-strong bg-cms-bg">
      <PanelHeader>
        <h2 className="m-0 truncate text-ui-lg font-semibold text-cms-text">{title}</h2>
      </PanelHeader>
      <ScrollArea className="min-h-0 flex-1" viewportClassName="px-2 pb-2">
        <nav aria-label={label ?? title}>{children}</nav>
      </ScrollArea>
    </aside>
  );
}

/** A titled run of rows. Groups after the first are separated by a hairline so they read as distinct sections. */
export function Group({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <div className="mt-3 space-y-0.5 border-t border-cms-line pt-3 first:mt-0 first:border-t-0">
      {title ? <div className={cn(eyebrowClass, "px-2 pb-1.5")}>{title}</div> : null}
      {children}
    </div>
  );
}

/** Rows without a group title (Pages, Assets, Settings). */
export function List({ children }: { children: ReactNode }) {
  return <div className="space-y-0.5 pt-2">{children}</div>;
}

type ItemProps = {
  active?: boolean;
  children: ReactNode;
  count?: number;
  onSelect: () => void;
};

/** One row: a label and an optional count. The accent is reserved for actions, so location is carried by fill and weight. */
export function Item({ active = false, children, count, onSelect }: ItemProps) {
  return (
    <button
      aria-current={active ? "page" : undefined}
      className={cn(
        "grid h-7 w-full grid-cols-fill-auto items-center gap-2 rounded-cms px-2 text-left text-ui transition-colors",
        active ? cn("bg-cms-raised font-medium text-cms-text", forcedCurrentClass) : "text-cms-muted hover:bg-cms-surface hover:text-cms-text",
        focusRing
      )}
      onClick={onSelect}
      type="button"
    >
      <span className="truncate">{children}</span>
      {count === undefined ? null : <span className={cn("tabular-nums text-cms-subtle", active && "forced-colors:text-[HighlightText]")}>{count}</span>}
    </button>
  );
}

/** Loading or empty text in place of rows. */
export function Message({ children }: { children: ReactNode }) {
  return <p className="m-0 px-2 py-3 text-ui leading-4 text-cms-subtle">{children}</p>;
}
