import { useEffect, useMemo, useState } from "react";
import type { AuthUser } from "@three-acts/auth";
import { CmsBackendProvider } from "../cms/backend-context";
import { describeCmsError } from "../cms/errors";
import type { RestCms } from "../cms/resolve-backend";
import { WORKSPACES_PATH, workspaceFromPath, workspacePath } from "../cms/workspace-paths";
import { CmsWorkspace } from "./cms-workspace";
import { WorkspaceDashboard, type WorkspaceDirectory } from "./workspace-dashboard";

export function ClientWorkspaces({ cms, onSignOut, user }: { cms: RestCms; onSignOut: () => Promise<void>; user: AuthUser }) {
  const [directory, setDirectory] = useState<WorkspaceDirectory>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(() => workspaceFromPath(window.location.pathname));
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

  const workspaces = directory.status === "ready" ? directory.workspaces : [];
  const active = workspaces.find(({ slug }) => slug === selected);
  const connection = useMemo(() => active ? cms.openWorkspace(active, user.id) : null, [active, cms, user.id]);

  function selectWorkspace(slug: string): void {
    // Keep the browser's Back entry for the directory. The editor already
    // guards this switch and remounts the data connection for the new slug.
    window.history.replaceState(null, "", workspacePath(slug));
    setSelected(slug);
    setRestoreFocus(true);
  }

  if (connection && active) {
    return (
      <CmsBackendProvider key={active.slug} {...connection} workspace={active}>
        <CmsWorkspace
          onOpenDashboard={() => {
            // Let the navigation guard commit its save or discard before unload.
            window.setTimeout(() => window.location.assign(WORKSPACES_PATH), 0);
          }}
          onSignOut={onSignOut}
          user={user}
          workspaceSwitcher={{ workspaces, onChange: selectWorkspace, restoreFocus }}
        />
      </CmsBackendProvider>
    );
  }

  return (
    <WorkspaceDashboard
      directory={directory}
      onRetry={() => { setDirectory({ status: "loading" }); setAttempt(attempt + 1); }}
      onSignOut={onSignOut}
      unavailableWorkspace={directory.status === "ready" && selected !== null}
      user={user}
    />
  );
}
