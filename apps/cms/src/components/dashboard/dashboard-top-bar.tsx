import type { ReactNode } from "react";
import { cn } from "@three-acts/utils";
import { focusRing, forcedCurrentClass, Logo } from "../atoms";
import { linkClick, type Navigate } from "./navigation";

export type DashboardTabLink = { id: string; label: string; href: string };

type DashboardTopBarProps = {
  activeTab: string;
  /** Right side: notifications and the account menu. */
  end: ReactNode;
  homeHref: string;
  navigate: Navigate;
  tabs: DashboardTabLink[];
};

/**
 * The top bar outside a site. On the agency dashboard its tabs are Dashboard,
 * Team and Settings; inside a client workspace, Overview, Members and
 * Settings. The logo returns to the dashboard.
 */
export function DashboardTopBar({ activeTab, end, homeHref, navigate, tabs }: DashboardTopBarProps) {
  return (
    <header className="flex h-header shrink-0 items-center border-b border-cms-line-strong bg-cms-bg">
      <a aria-label="All workspaces" className={cn("grid h-full w-9.25 shrink-0 place-items-center rounded-cms", focusRing)} href={homeHref} onClick={linkClick(homeHref, navigate)}>
        <Logo alt="" />
      </a>
      <div className="flex h-full min-w-0 flex-1 items-center justify-between pl-2 pr-3">
        <nav aria-label="Dashboard" className="flex h-full items-center gap-1">
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <a
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full items-center border-b-2 px-1.5 pt-0.5 text-ui font-medium transition-colors",
                  active ? cn("border-cms-text text-cms-text", forcedCurrentClass) : "border-transparent text-cms-muted hover:text-cms-text",
                  focusRing
                )}
                href={tab.href}
                key={tab.id}
                onClick={linkClick(tab.href, navigate)}
              >
                {tab.label}
              </a>
            );
          })}
        </nav>
        <div className="flex items-center gap-1.5">{end}</div>
      </div>
    </header>
  );
}
