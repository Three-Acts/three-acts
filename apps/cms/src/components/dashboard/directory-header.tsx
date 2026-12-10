import type { ReactNode } from "react";
import { cn } from "@three-acts/utils";
import { Avatar, controlShadow, focusRing, Input, Skeleton, wellShadow } from "../atoms";
import { DashboardIcon } from "./dashboard-icon";

export type DirectoryView = "grid" | "list";

type DirectoryHeaderProps = {
  /** Create and invite buttons, rightmost. */
  actions?: ReactNode;
  /** While the directory loads the toolbar is disabled and, inside a workspace, the name is a skeleton. */
  loading?: boolean;
  /** Search and the grid/list switch; off when there's nothing to search. */
  search?: { label: string; placeholder: string; query: string; onQuery: (query: string) => void; view: DirectoryView; onView: (view: DirectoryView) => void };
  /** The heading: a plain title on the agency dashboard, the workspace mark, name and counts inside a workspace. */
  heading: { kind: "title"; title: string } | { kind: "workspace"; name?: string; logoUrl?: string; sites?: number; members?: number };
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The row above the workspace or site directory. */
export function DirectoryHeader({ actions, heading, loading, search }: DirectoryHeaderProps) {
  return (
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-3">
      {heading.kind === "title" ? (
        <h1 className="m-0 text-title font-semibold text-cms-text">{heading.title}</h1>
      ) : (
        <div className="flex min-w-0 items-center gap-3">
          {heading.name ? <Avatar name={heading.name} shape="workspace" size="lg" src={heading.logoUrl} /> : <Skeleton className="size-10 rounded-cms" />}
          <div className="flex min-w-0 flex-col">
            {heading.name ? <h1 className="m-0 truncate text-title font-semibold text-cms-text">{heading.name}</h1> : <Skeleton className="my-1 h-3.5 w-40" />}
            {heading.name && heading.sites !== undefined ? (
              <p className="m-0 flex items-center gap-3 text-ui text-cms-subtle">
                <span className="flex items-center gap-1"><DashboardIcon name="globe" />{plural(heading.sites, "site", "sites")}</span>
                {heading.members !== undefined ? <span className="flex items-center gap-1"><DashboardIcon name="users-three" />{plural(heading.members, "member", "members")}</span> : null}
              </p>
            ) : null}
          </div>
        </div>
      )}
      <div className="flex items-center gap-1">
        {search ? (
          <>
            <Input
              aria-label={search.label}
              disabled={loading}
              frameClassName="w-60"
              onChange={(event) => search.onQuery(event.target.value)}
              placeholder={search.placeholder}
              type="search"
              value={search.query}
            />
            <ViewSwitch disabled={loading} onView={search.onView} view={search.view} />
          </>
        ) : null}
        {actions}
      </div>
    </div>
  );
}

const views: { value: DirectoryView; label: string; icon: "grid-four" | "list-bullets" }[] = [
  { value: "grid", label: "Grid", icon: "grid-four" },
  { value: "list", label: "List", icon: "list-bullets" }
];

/** Grid or list: a two-item segmented control of icon buttons. */
function ViewSwitch({ disabled, onView, view }: { disabled?: boolean; onView: (view: DirectoryView) => void; view: DirectoryView }) {
  return (
    <div aria-label="View" className={cn("flex h-control-sm items-center gap-0.5 rounded-cms border border-cms-line-strong bg-cms-surface p-px", wellShadow)} role="group">
      {views.map((option) => {
        const active = option.value === view;
        return (
          <button
            aria-label={option.label}
            aria-pressed={active}
            className={cn(
              "grid size-6 place-items-center rounded-cms-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              active ? cn("bg-cms-raised text-cms-text", controlShadow) : "text-cms-muted hover:text-cms-text",
              focusRing
            )}
            disabled={disabled}
            key={option.value}
            onClick={() => onView(option.value)}
            type="button"
          >
            <DashboardIcon name={option.icon} />
          </button>
        );
      })}
    </div>
  );
}
