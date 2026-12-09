import { useId, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, LogOut, UserCircle } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { cn } from "@three-acts/utils";
import type { AuthUser } from "@three-acts/auth";
import { Button, buttonVariants, Logo, PanelHeader, popupClass, Select } from "../atoms";
import { useCmsConnection } from "../../cms/backend-context";
import type { ClientWorkspace } from "../../cms/resolve-backend";
import { usePublish } from "../../hooks/use-publish";
import { WorkspaceTabs } from "./workspace-tabs";
import type { WorkspaceTab } from "./workspace-tabs";
import { PublishReview, type PublishDestination } from "./publish-review";

export type WorkspaceSwitcher = {
  workspaces: ClientWorkspace[];
  onChange: (slug: string) => void;
  restoreFocus: boolean;
};

type TopBarProps = {
  activeTab: WorkspaceTab;
  availableTabs: WorkspaceTab[];
  onTabChange: (tab: WorkspaceTab) => void;
  /** Runs before the queue is published (e.g. save the open record's pending edits). */
  onBeforePublish?: () => Promise<unknown>;
  onPublished?: () => void;
  onSignOut: () => Promise<void>;
  user: AuthUser;
  workspaceSwitcher?: WorkspaceSwitcher;
};

const currentDestination: PublishDestination = {
  id: "current-site",
  label: "Current site",
  description: "Publish to the current website."
};

export function TopBar({ activeTab, availableTabs, onBeforePublish, onPublished, onSignOut, onTabChange, user, workspaceSwitcher }: TopBarProps) {
  const { workspace } = useCmsConnection();
  const destination = workspace
    ? { id: workspace.slug, label: workspace.name, description: "Publish to this workspace’s website.", url: workspace.siteUrl }
    : currentDestination;
  const publishTriggerId = useId();
  const retryTriggerId = useId();
  const { publish, retryDeployment, isPublishing, progress } = usePublish({ beforePublish: onBeforePublish, onPublished });
  // The anchored panel stays mounted through its exit motion.
  const [publishReview, setPublishReview] = useState<{ mode: "publish" | "deployment"; open: boolean }>({ mode: "publish", open: false });

  return (
    <Popover.Root
      open={publishReview.open}
      onOpenChange={(open) => setPublishReview((current) => ({ ...current, open }))}
      triggerId={publishReview.mode === "deployment" ? retryTriggerId : publishTriggerId}
    >
      <PanelHeader className="h-auto min-h-header flex-wrap justify-between gap-y-1 border-cms-line-strong bg-cms-bg py-1 sm:pointer-fine:h-header sm:flex-nowrap">
        <div className="flex min-w-0 items-center gap-3">
          <Logo />
          <WorkspaceTabs activeTab={activeTab} available={availableTabs} onChange={onTabChange} />
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-1.5">
          {workspace && workspaceSwitcher && (workspaceSwitcher.workspaces.length > 1 ? (
            <Select
              ariaLabel="Client workspace"
              autoFocus={workspaceSwitcher.restoreFocus}
              className="min-w-0 max-w-40 pointer-coarse:min-h-10"
              disabled={isPublishing}
              onValueChange={(slug) => {
                if (slug !== workspace.slug) workspaceSwitcher.onChange(slug);
              }}
              options={workspaceSwitcher.workspaces.map(({ slug, name }) => ({ value: slug, label: name }))}
              size="sm"
              value={workspace.slug}
            />
          ) : <span className="max-w-40 truncate px-2 text-cms-muted" title={workspace.name}>{workspace.name}</span>)}
          {/* Account menu: who is signed in, and Sign out as a deliberate second step. */}
          <Menu.Root>
            <Menu.Trigger aria-label={`Account: ${user.name}`} className={cn(buttonVariants({ variant: "ghost" }), "max-w-50 gap-1.5")}>
              <UserCircle aria-hidden="true" size={15} />
              <span className="hidden truncate sm:inline">{user.name}</span>
              <ChevronDown aria-hidden="true" size={12} />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner align="end" className="z-60 outline-none" sideOffset={4}>
                <Menu.Popup className={cn(popupClass, "min-w-52 p-1 text-ui")}>
                  <div className="px-2 pb-1.5 pt-1">
                    <p className="m-0 text-ui text-cms-subtle">Signed in as</p>
                    <p className="m-0 truncate text-ui font-medium text-cms-text">{user.email ?? user.name}</p>
                  </div>
                  <Menu.Separator className="mx-1 my-1 h-px bg-cms-line" />
                  <Menu.Item className="flex cursor-default items-center gap-2 rounded-cms-sm px-2 py-1.5 outline-none data-highlighted:bg-cms-raised" onClick={() => void onSignOut()}>
                    <LogOut aria-hidden="true" size={13} />
                    Sign out
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Button
            aria-label={isPublishing ? "Publishing site" : "Publish site"}
            className="group"
            disabled={isPublishing}
            onClick={() => setPublishReview((current) => ({ ...current, mode: "publish" }))}
            render={<Popover.Trigger id={publishTriggerId} />}
            variant="primary"
          >
            {isPublishing ? <Loader2 aria-hidden="true" className="animate-spin" size={12} /> : null}
            {isPublishing ? "Publishing…" : "Publish"}
            <ChevronDown aria-hidden="true" className="transition-transform group-data-popup-open:rotate-180" size={12} />
          </Button>
        </div>
      </PanelHeader>
      {progress ? (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-cms-line-strong bg-cms-surface px-3 py-2 text-ui" role="status" aria-live="polite">
          <span className="flex shrink-0 items-center gap-1.5 font-medium text-cms-text">
            {isPublishing ? <Loader2 aria-hidden="true" className="animate-spin text-cms-pending" size={13} /> : progress.phase === "ready" ? <CheckCircle2 aria-hidden="true" className="text-cms-success" size={13} /> : <AlertCircle aria-hidden="true" className="text-cms-draft" size={13} />}
            {progress.title}
          </span>
          <span className="min-w-0 flex-1 basis-60 leading-relaxed text-cms-muted">{progress.description}</span>
          {progress.canRetryDeployment ? (
            <Button
              disabled={isPublishing}
              onClick={() => setPublishReview((current) => ({ ...current, mode: "deployment" }))}
              render={<Popover.Trigger id={retryTriggerId} />}
            >
              Retry site rebuild
            </Button>
          ) : null}
        </div>
      ) : null}
      <PublishReview
        destination={destination}
        mode={publishReview.mode}
        onClose={() => setPublishReview((current) => ({ ...current, open: false }))}
        onConfirm={() => {
          const action = publishReview.mode === "deployment" ? retryDeployment : publish;
          setPublishReview((current) => ({ ...current, open: false }));
          void action();
        }}
        open={publishReview.open}
      />
    </Popover.Root>
  );
}
