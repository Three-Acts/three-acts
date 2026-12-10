import { useCallback, useEffect, useMemo, useState } from "react";
import type { AuthUser } from "@three-acts/auth";
import type { WorkspaceCapabilities } from "@three-acts/agency";
import { ApiRequestError } from "@three-acts/utils";
import { CmsBackendProvider } from "../cms/backend-context";
import type { ResolvedCmsBackend } from "../cms/resolve-backend";
import { WORKSPACES_PATH, sitePath, workspacePath, workspaceRoute } from "../cms/workspace-paths";
import { ToastProvider } from "../components/atoms";
import { CmsWorkspace } from "./cms-workspace";
import { WorkspacesDashboard, type DashboardNotice, type DirectoryWorkspace, type WorkspaceDirectory } from "./workspaces-dashboard";

/** Without the agency store everyone who can sign in opens every workspace they're listed in, and nothing else. */
const OPEN_ONLY: WorkspaceCapabilities = { open: true, manageSites: false, manageMembers: false, invite: false, editSettings: false, delete: false };

/**
 * Loads the directory without throwing. When only the list fails, `me` is kept
 * so the error state still shows notifications and the New workspace action.
 */
async function loadDirectory(cms: ResolvedCmsBackend, signal: AbortSignal): Promise<WorkspaceDirectory> {
  const [me, workspaces] = await Promise.allSettled([cms.agency.me(), cms.agency.workspaces()]);
  const storeOff = [me, workspaces].some(
    (result) => result.status === "rejected" && result.reason instanceof ApiRequestError && result.reason.code === "agency_unavailable"
  );
  if (storeOff) {
    try {
      const list = await cms.listWorkspaces(signal);
      return { status: "ready", workspaces: list.map((workspace) => ({ ...workspace, capabilities: OPEN_ONLY })) };
    } catch {
      return { status: "error" };
    }
  }
  const known = me.status === "fulfilled" ? me.value : undefined;
  if (!known || workspaces.status === "rejected") return { status: "error", me: known };
  return { status: "ready", me: known, workspaces: workspaces.value };
}

export function ClientWorkspaces({ cms, onSignOut, user }: { cms: ResolvedCmsBackend; onSignOut: () => Promise<void>; user: AuthUser }) {
  const [directory, setDirectory] = useState<WorkspaceDirectory>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [route, setRoute] = useState(() => workspaceRoute(window.location.pathname));
  const [notice, setNotice] = useState<DashboardNotice>();
  const [restoreFocus, setRestoreFocus] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void loadDirectory(cms, controller.signal).then(
      (loaded) => {
        if (!controller.signal.aborted) setDirectory(loaded);
      },
      () => {
        if (!controller.signal.aborted) setDirectory({ status: "error" });
      }
    );
    return () => controller.abort();
  }, [attempt, cms]);

  useEffect(() => {
    const onPopState = () => setRoute(workspaceRoute(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  /** Moves within the dashboard without reloading. Opening a site is a full page load instead, so the editor's guards cover leaving it. */
  const navigate = useCallback((href: string) => {
    if (href === window.location.pathname) return;
    window.history.pushState(null, "", href);
    setRoute(workspaceRoute(href));
    window.scrollTo(0, 0);
  }, []);

  const workspaces = directory.status === "ready" ? directory.workspaces : undefined;
  const workspaceSlug = route.type === "workspace" || route.type === "editor" ? route.workspaceSlug : undefined;
  const workspace = workspaceSlug ? workspaces?.find(({ slug }) => slug === workspaceSlug) : undefined;
  const site = route.type === "editor" ? workspace?.sites.find(({ slug }) => slug === route.siteSlug) : undefined;

  // An address that doesn't lead anywhere (deleted, renamed, no access) falls
  // back to the nearest page that exists. The route changes while rendering,
  // so the missing page never paints; the address bar follows in the effect.
  const [fallbackAddress, setFallbackAddress] = useState<{ href: string }>();
  const fallback: { href: string; notice: DashboardNotice } | undefined = !workspaces ? undefined
    : route.type === "invalid" || (workspaceSlug && !workspace) ? { href: WORKSPACES_PATH, notice: "workspace-unavailable" }
    : route.type === "editor" && workspace && !site ? { href: workspacePath(workspace.slug), notice: "site-unavailable" }
    : undefined;
  if (fallback) {
    setRoute(workspaceRoute(fallback.href));
    setNotice(fallback.notice);
    setFallbackAddress({ href: fallback.href });
  }
  useEffect(() => {
    if (fallbackAddress) window.history.replaceState(null, "", fallbackAddress.href);
  }, [fallbackAddress]);

  const connection = useMemo(() => workspace && site ? cms.openSite(workspace, site, user.id) : null, [workspace, site, cms, user.id]);

  function selectSite(slug: string, siteSlug: string): void {
    // Keep the browser's Back entry for the workspace. The editor already
    // guards this switch and remounts the data connection for the new site.
    window.history.replaceState(null, "", sitePath(slug, siteSlug));
    setRoute({ type: "editor", workspaceSlug: slug, siteSlug });
    setRestoreFocus(true);
  }

  const updateWorkspaces = useCallback((change: (current: DirectoryWorkspace[]) => DirectoryWorkspace[]) => {
    setDirectory((current) => current.status === "ready" ? { ...current, workspaces: change(current.workspaces) } : current);
  }, []);
  const noticeShown = useCallback(() => setNotice(undefined), []);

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
    <ToastProvider>
      <WorkspacesDashboard
        agency={cms.agency}
        directory={directory}
        navigate={navigate}
        notice={notice}
        onNoticeShown={noticeShown}
        onRetry={() => {
          setDirectory((current) => ({ status: "loading", me: current.me }));
          setAttempt((count) => count + 1);
        }}
        onSignOut={onSignOut}
        updateWorkspaces={updateWorkspaces}
        user={user}
        workspaceSlug={route.type === "workspace" ? route.workspaceSlug : route.type === "editor" ? route.workspaceSlug : undefined}
      />
    </ToastProvider>
  );
}
