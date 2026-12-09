import type { ReactNode } from "react";
import { Avatar, Input, Skeleton } from "../atoms";

type TabHeaderProps = {
  title: string;
  description?: ReactNode;
  /** Inside a client workspace: its mark left of the title. A skeleton until the name is known. */
  logo?: { name?: string; src?: string };
  /** Quiet text left of the toolbar, e.g. "Unsaved changes" on a settings tab. */
  status?: string;
  search?: { label: string; placeholder: string; query: string; onQuery: (query: string) => void; disabled?: boolean };
  /** Buttons, rightmost: Invite on Team, Save on Settings. */
  actions?: ReactNode;
};

/** The row above a dashboard tab's content: its title and description, then status, search and actions. */
export function TabHeader({ actions, description, logo, search, status, title }: TabHeaderProps) {
  return (
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 items-center gap-3">
        {logo ? logo.name ? <Avatar name={logo.name} shape="workspace" size="lg" src={logo.src} /> : <Skeleton className="size-10 shrink-0 rounded-cms" /> : null}
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="m-0 truncate text-title font-semibold text-cms-text">{title}</h1>
          {description ? <p className="m-0 truncate text-ui text-cms-muted">{description}</p> : null}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {/* Always mounted so the change is announced; empty, it leaves the flex flow and adds no gap. */}
        <p aria-live="polite" className="m-0 whitespace-nowrap text-ui text-cms-subtle empty:absolute">{status}</p>
        {search ? (
          <Input
            aria-label={search.label}
            disabled={search.disabled}
            frameClassName="w-60"
            onChange={(event) => search.onQuery(event.target.value)}
            placeholder={search.placeholder}
            type="search"
            value={search.query}
          />
        ) : null}
        {actions}
      </div>
    </div>
  );
}
