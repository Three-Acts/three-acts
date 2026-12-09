import { Menu } from "@base-ui/react/menu";
import { ArrowLeft, Check, Plus } from "lucide-react";
import { cn } from "@three-acts/utils";
import type { ClientSite } from "../../cms/resolve-backend";
import { Avatar, focusRing, popupClass } from "../atoms";
import { DashboardIcon } from "../dashboard/dashboard-icon";

export type SiteSwitcherProps = {
  site: ClientSite;
  sites: ClientSite[];
  workspaceName: string;
  disabled?: boolean;
  onChange: (slug: string) => void;
  /** Opens the workspace's New site dialog; left out when the person can't add sites. */
  onNewSite?: () => void;
  onAllWorkspaces?: () => void;
  /** Focus the trigger on mount, after a switch remounted the workspace. */
  autoFocus?: boolean;
};

const itemClass = "flex cursor-default items-center gap-2 rounded-cms-sm px-2 outline-none select-none data-highlighted:bg-cms-raised";

/** "https://docs.example.com/" → "docs.example.com". */
function host(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).host;
  } catch {
    return undefined;
  }
}

/** The workspace / site breadcrumb at the left of the site top bar, opening the workspace's other sites. */
export function SiteSwitcher({ autoFocus, disabled, onAllWorkspaces, onChange, onNewSite, site, sites, workspaceName }: SiteSwitcherProps) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`Site: ${site.name} in ${workspaceName}. Switch site`}
        autoFocus={autoFocus}
        className={cn("flex h-7 min-w-0 items-center gap-2 rounded-cms py-1 pl-1 pr-2 text-ui transition-colors hover:bg-cms-surface data-popup-open:bg-cms-surface disabled:pointer-events-none", focusRing)}
        disabled={disabled}
      >
        <Avatar className="size-5" name={workspaceName} shape="workspace" />
        <span className="truncate text-cms-muted">{workspaceName}</span>
        <span aria-hidden="true" className="text-cms-subtle">/</span>
        <span className="truncate font-medium text-cms-text">{site.name}</span>
        <DashboardIcon className="text-cms-muted" name="caret-up-down" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="start" className="z-60 outline-none" sideOffset={6}>
          <Menu.Popup className={cn(popupClass, "w-75 p-1 text-ui")}>
            <Menu.RadioGroup onValueChange={(slug: string) => { if (slug !== site.slug) onChange(slug); }} value={site.slug}>
              {sites.map((option) => {
                const address = host(option.siteUrl);
                return (
                  <Menu.RadioItem className={cn(itemClass, "items-start py-2")} closeOnClick key={option.slug} value={option.slug}>
                    <DashboardIcon className="mt-px text-cms-success" name="globe" />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="truncate text-cms-text">{option.name}</span>
                      <span className="truncate text-cms-subtle">{[workspaceName, address].filter(Boolean).join(" · ")}</span>
                    </span>
                    <Menu.RadioItemIndicator className="shrink-0 text-cms-accent">
                      <Check aria-hidden="true" size={13} />
                    </Menu.RadioItemIndicator>
                  </Menu.RadioItem>
                );
              })}
            </Menu.RadioGroup>
            {onNewSite || onAllWorkspaces ? <Menu.Separator className="mx-1 my-1 h-px bg-cms-line" /> : null}
            {onNewSite ? (
              <Menu.Item className={cn(itemClass, "h-7.5")} onClick={onNewSite}>
                <Plus aria-hidden="true" className="text-cms-muted" size={13} />
                New site
              </Menu.Item>
            ) : null}
            {onAllWorkspaces ? (
              <Menu.Item className={cn(itemClass, "h-7.5")} onClick={onAllWorkspaces}>
                <ArrowLeft aria-hidden="true" className="text-cms-muted" size={13} />
                All workspaces
              </Menu.Item>
            ) : null}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
