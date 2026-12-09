import { useEffect, useId, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronDown, Loader2 } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import type { AuthUser } from "@three-acts/auth";
import { Button, Logo, PanelHeader, Select } from "../atoms";
import { useCmsConnection } from "../../cms/backend-context";
import type { ClientWorkspace } from "../../cms/resolve-backend";
import { AccountMenu } from "./account-menu";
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
  onOpenDashboard?: () => void;
  user: AuthUser;
  workspaceSwitcher?: WorkspaceSwitcher;
};

const currentDestination: PublishDestination = {
  id: "current-site",
  label: "Current site",
  description: "Publish to the current website."
};

export function TopBar({ activeTab, availableTabs, onOpenDashboard, onBeforePublish, onPublished, onSignOut, onTabChange, user, workspaceSwitcher }: TopBarProps) {
  const { workspace } = useCmsConnection();
  const destination = workspace
    ? { id: workspace.slug, label: workspace.name, description: "Publish to this workspace’s website.", url: workspace.siteUrl }
    : currentDestination;
  const publishTriggerId = useId();
  const retryTriggerId = useId();
  const { publish, retryDeployment, isPublishing, progress } = usePublish({ beforePublish: onBeforePublish, onPublished });

  useEffect(() => {
    if (!isPublishing) return;
    function protectPublication(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", protectPublication);
    return () => window.removeEventListener("beforeunload", protectPublication);
  }, [isPublishing]);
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
          {onOpenDashboard ? (
            <Button aria-label="Back to client workspaces" className="gap-1 sm:gap-1.5" disabled={isPublishing} onClick={onOpenDashboard} variant="ghost">
              <ArrowLeft aria-hidden="true" size={14} />
              <span className="hidden sm:inline">Workspaces</span>
            </Button>
          ) : <Logo />}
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
          <AccountMenu onSignOut={onSignOut} user={user} />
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
