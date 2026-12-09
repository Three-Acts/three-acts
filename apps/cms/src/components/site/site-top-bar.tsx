import { useId } from "react";
import { Check, ChevronDown, Loader2, MoreHorizontal } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import type { AuthUser } from "@three-acts/auth";
import { cn } from "@three-acts/utils";
import { Button, focusRing, IconButton, Logo, popupClass, SegmentedControl, SegmentedControlItem, segmentActiveClass, segmentItemClass, Tooltip } from "../atoms";
import { useCmsConnection } from "../../cms/backend-context";
import { useSitePublishing } from "../../hooks/use-site-publishing";
import { DashboardIcon } from "../dashboard/dashboard-icon";
import { DashboardAccountMenu } from "../dashboard/dashboard-account-menu";
import { PublishReview, type PublishDestination } from "../workspace/publish-review";
import { SiteSwitcher, type SiteSwitcherProps } from "./site-switcher";
import { PREVIEW_DEVICES, OTHER_PREVIEW_WIDTHS, type PreviewWidth } from "./preview-widths";

type SiteTopBarProps = {
  onSignOut: () => Promise<void>;
  /** The brand mark goes back to the workspace's sites. */
  onOpenWorkspace?: () => void;
  /** Null in edit mode; the width the site preview shows otherwise. */
  preview: PreviewWidth | null;
  onPreviewChange: (preview: PreviewWidth | null) => void;
  switcher?: Omit<SiteSwitcherProps, "site" | "workspaceName" | "disabled">;
  user: AuthUser;
};

const currentDestination: PublishDestination = {
  id: "current-site",
  label: "Current site",
  description: "Publish to the current website."
};

/** "Staging and example.com" once the site has a primary domain; staging alone before. */
function publishDestination(info: ReturnType<typeof useSitePublishing>["info"], fallback: PublishDestination): PublishDestination {
  if (!info?.connected) return fallback;
  const primary = info.domains.find((domain) => domain.primary)?.name;
  return primary
    ? { id: `${fallback.id}/production`, label: `Staging and ${primary}`, description: "Updates the staging address and every custom domain." }
    : { id: `${fallback.id}/staging`, label: "Staging", description: "Updates the staging address. Add a domain in Settings › Publishing to go live at your own address." };
}

/**
 * The top bar of a site. Edit: the workspace / site switcher on the left.
 * Preview: the device widths instead. Right: Preview, Publish and the account.
 */
export function SiteTopBar({ onOpenWorkspace, onPreviewChange, onSignOut, preview, switcher, user }: SiteTopBarProps) {
  const { site, workspace } = useCmsConnection();
  const { closeReview, info, openReview, publish, rebuild, review, running } = useSitePublishing();
  const destination = publishDestination(
    info,
    workspace && site ? { id: `${workspace.key}/${site.slug}`, label: site.name, description: workspace.name, url: site.siteUrl } : currentDestination
  );
  const publishTriggerId = useId();
  const isPublishing = running === "publish";

  const brand = <Logo alt="" />;

  return (
    // A retry opened from a toast anchors to the Publish button too.
    <Popover.Root
      open={review.open}
      onOpenChange={(open) => (open ? openReview("publish") : closeReview())}
      triggerId={publishTriggerId}
    >
      <header className="flex h-header shrink-0 items-center border-b border-cms-line-strong bg-cms-bg">
        {onOpenWorkspace && workspace ? (
          <Tooltip content={`${workspace.name} sites`}>
            <button aria-label={`Back to ${workspace.name} sites`} className={cn("grid h-full w-9.25 shrink-0 place-items-center rounded-cms", focusRing)} disabled={running !== null} onClick={onOpenWorkspace} type="button">
              {brand}
            </button>
          </Tooltip>
        ) : (
          <span className="grid h-full w-9.25 shrink-0 place-items-center">{brand}</span>
        )}
        <div className="flex h-full min-w-0 flex-1 items-center justify-between gap-3 pl-2 pr-3">
          <div className="flex min-w-0 items-center gap-3">
            {preview ? (
              <DeviceWidths onChange={onPreviewChange} value={preview} />
            ) : site && workspace && switcher ? (
              <SiteSwitcher {...switcher} disabled={running !== null} site={site} workspaceName={workspace.name} />
            ) : site ? (
              <span className="truncate px-2 font-medium text-cms-text">{site.name}</span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Tooltip content={preview ? "Back to editing" : "Preview the site"}>
              <IconButton
                aria-label="Preview"
                aria-pressed={preview !== null}
                className={cn(!preview && "bg-transparent shadow-none hover:bg-cms-surface")}
                onClick={() => onPreviewChange(preview ? null : PREVIEW_DEVICES[0])}
              >
                <DashboardIcon name="play" />
              </IconButton>
            </Tooltip>
            <Button
              aria-label={isPublishing ? "Publishing site" : "Publish site"}
              className="group"
              size="md"
              disabled={running !== null}
              render={<Popover.Trigger id={publishTriggerId} />}
            >
              {isPublishing ? <Loader2 aria-hidden="true" className="animate-spin" size={12} /> : null}
              {isPublishing ? "Publishing…" : "Publish"}
              <ChevronDown aria-hidden="true" className="transition-transform group-data-popup-open:rotate-180" size={13} />
            </Button>
            <DashboardAccountMenu email={user.email} name={user.name} onSignOut={onSignOut} />
          </div>
        </div>
      </header>
      <PublishReview
        destination={destination}
        mode={review.mode}
        onClose={closeReview}
        onConfirm={(count) => {
          closeReview();
          if (review.mode === "deployment") rebuild();
          else publish(count);
        }}
        open={review.open}
      />
    </Popover.Root>
  );
}

/** Desktop, tablet and mobile widths, "…" for another, and the width in use. */
function DeviceWidths({ onChange, value }: { onChange: (width: PreviewWidth) => void; value: PreviewWidth }) {
  const device = PREVIEW_DEVICES.find((option) => option.width === value.width);
  return (
    <>
      <SegmentedControl aria-label="Preview width" onValueChange={(id) => onChange(PREVIEW_DEVICES.find((option) => option.id === id) ?? PREVIEW_DEVICES[0])} value={device?.id ?? null}>
        {PREVIEW_DEVICES.map((option) => (
          <SegmentedControlItem icon={<DashboardIcon name={option.icon} />} key={option.id} label={`${option.label}, ${option.width} px`} value={option.id} />
        ))}
        <Menu.Root>
          <Tooltip content="Other widths">
            <Menu.Trigger aria-label="Other widths" className={cn(segmentItemClass, !device && segmentActiveClass, "data-popup-open:text-cms-text")}>
              <MoreHorizontal aria-hidden="true" size={14} />
            </Menu.Trigger>
          </Tooltip>
          <Menu.Portal>
            <Menu.Positioner align="start" className="z-60 outline-none" sideOffset={6}>
              <Menu.Popup className={cn(popupClass, "min-w-36 p-1 text-ui")}>
                <Menu.RadioGroup onValueChange={(width: number) => onChange({ id: "other", width })} value={value.width}>
                  {OTHER_PREVIEW_WIDTHS.map((width) => (
                    <Menu.RadioItem className="flex h-7 cursor-default items-center justify-between gap-3 rounded-cms-sm px-2 outline-none select-none data-highlighted:bg-cms-raised" closeOnClick key={width} value={width}>
                      {width} px
                      <Menu.RadioItemIndicator className="text-cms-accent"><Check aria-hidden="true" size={13} /></Menu.RadioItemIndicator>
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </SegmentedControl>
      <span className="tabular-nums text-cms-subtle">{value.width} px</span>
    </>
  );
}
