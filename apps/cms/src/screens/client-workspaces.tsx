import { useEffect, useMemo, useState } from "react";
import type { AuthUser } from "@three-acts/auth";
import { CmsBackendProvider } from "../cms/backend-context";
import { describeCmsError } from "../cms/errors";
import type { ClientWorkspace, RestCms } from "../cms/resolve-backend";
import { Button } from "../components/atoms";
import { CmsWorkspace } from "./cms-workspace";

type WorkspaceList =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; workspaces: ClientWorkspace[] };

function readLastWorkspace(editorId: string): string | null {
  try {
    return sessionStorage.getItem(`three-acts:cms-workspace:${editorId}`);
  } catch {
    return null;
  }
}

export function ClientWorkspaces({ cms, onSignOut, user }: { cms: RestCms; onSignOut: () => Promise<void>; user: AuthUser }) {
  const [state, setState] = useState<WorkspaceList>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(() => readLastWorkspace(user.id));
  const [restoreFocus, setRestoreFocus] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void cms.listWorkspaces(controller.signal).then(
      (workspaces) => {
        if (!controller.signal.aborted) setState({ status: "ready", workspaces });
      },
      (error) => {
        if (!controller.signal.aborted) setState({ status: "error", message: describeCmsError(error) });
      }
    );
    return () => controller.abort();
  }, [attempt, cms]);

  const workspaces = state.status === "ready" ? state.workspaces : [];
  const active = workspaces.find(({ slug }) => slug === selected) ?? workspaces[0];
  const connection = useMemo(() => active ? cms.openWorkspace(active, user.id) : null, [active, cms, user.id]);

  function selectWorkspace(slug: string): void {
    setSelected(slug);
    setRestoreFocus(true);
    try {
      sessionStorage.setItem(`three-acts:cms-workspace:${user.id}`, slug);
    } catch {
      // The selector still works when browser storage is disabled.
    }
  }

  if (connection && active) {
    return (
      <CmsBackendProvider key={active.slug} {...connection} workspace={active}>
        <CmsWorkspace
          onSignOut={onSignOut}
          user={user}
          workspaceSwitcher={{ workspaces, onChange: selectWorkspace, restoreFocus }}
        />
      </CmsBackendProvider>
    );
  }

  if (state.status === "loading") {
    return <main className="grid min-h-screen place-items-center bg-cms-bg text-cms-muted" role="status">Loading workspaces…</main>;
  }

  const failed = state.status === "error";
  return (
    <main className="grid min-h-screen place-items-center bg-cms-bg p-6 text-cms-text">
      <div className="grid max-w-96 gap-3">
        <h1 className="m-0 text-ui-lg font-semibold">{failed ? "Workspaces could not load" : "No client workspaces"}</h1>
        <p className="m-0 text-ui text-cms-muted" role={failed ? "alert" : undefined}>
          {failed ? state.message : "Ask your administrator for access to a client workspace."}
        </p>
        <div className="flex gap-2">
          {failed ? <Button onClick={() => { setState({ status: "loading" }); setAttempt(attempt + 1); }} variant="primary">Try again</Button> : null}
          <Button onClick={() => void onSignOut()}>Sign out</Button>
        </div>
      </div>
    </main>
  );
}
