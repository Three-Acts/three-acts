import { useEffect, useMemo, useState } from "react";
import type { AuthUser } from "@three-acts/auth";
import { CmsBackendProvider } from "../cms/backend-context";
import { describeCmsError } from "../cms/errors";
import type { ResolvedCmsBackend } from "../cms/resolve-backend";
import { sitePath, workspacePath, workspaceRoute } from "../cms/workspace-paths";
import { CmsWorkspace } from "./cms-workspace";
import { WorkspaceDashboard, type WorkspaceDirectory } from "./workspace-dashboard";

export function ClientWorkspaces({ cms, onSignOut, user }: { cms: ResolvedCmsBackend; onSignOut: () => Promise<void>; user: AuthUser }) {
  const [directory, setDirectory] = useState<WorkspaceDirectory>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [route, setRoute] = useState(() => workspaceRoute(window.location.pathname));
  const [restoreFocus, setRestoreFocus] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void cms.listWorkspaces(controller.signal).then(
      (workspaces) => {
        if (!controller.signal.aborted) setDirectory({ status: "ready", workspaces });
      },
      (error) => {
        if (!controller.signal.aborted) setDirectory({ status: "error", message: describeCmsError(error) });
      }
    );
    return () => controller.abort();
  }, [attempt, cms]);

  const workspace = (route.type === "editor" || route.type === "workspace") && directory.status === "ready"
    ? directory.workspaces.find(({ slug }) => slug === route.workspaceSlug) : undefined;
  const site = route.type === "editor" ? workspace?.sites.find(({ slug }) => slug === route.siteSlug) : undefined;
  const connection = useMemo(() => workspace && site ? cms.openSite(workspace, site, user.id) : null, [workspace, site, cms, user.id]);

  function selectSite(workspaceSlug: string, siteSlug: string): void {
    // Keep the browser's Back entry for the workspace. The editor already
    // guards this switch and remounts the data connection for the new site.
    window.history.replaceState(null, "", sitePath(workspaceSlug, siteSlug));
    setRoute({ type: "editor", workspaceSlug, siteSlug });
    setRestoreFocus(true);
  }

  if (connection && workspace && site) {
    return (
      <CmsBackendProvider key={sitePath(workspace.slug, site.slug)} {...connection} site={site} workspace={workspace}>
        <CmsWorkspace
          onOpenWorkspace={() => {
            // Let the navigation guard commit its save or discard before unload.
            window.setTimeout(() => window.location.assign(workspacePath(workspace.slug)), 0);
          }}
          onSignOut={onSignOut}
          user={user}
          siteSwitcher={{ sites: workspace.sites, onChange: (slug) => selectSite(workspace.slug, slug), restoreFocus }}
        />
      </CmsBackendProvider>
    );
  }

  return (
    <WorkspaceDashboard
      directory={directory}
      onRetry={() => { setDirectory({ status: "loading" }); setAttempt(attempt + 1); }}
      onSignOut={onSignOut}
      unavailable={directory.status === "ready" && route.type !== "directory" && (!workspace || route.type === "editor")}
      user={user}
      workspace={workspace}
    />
  );
}
