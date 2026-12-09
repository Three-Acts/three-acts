import { useAuth } from "@three-acts/auth/react";
import { TooltipProvider } from "./components/atoms";
import { CmsBackendProvider } from "./cms/backend-context";
import type { ResolvedCmsBackend } from "./cms/resolve-backend";
import { ClientWorkspaces } from "./screens/client-workspaces";
import { CmsWorkspace } from "./screens/cms-workspace";
import { LoginScreen } from "./screens/login-screen";

export function App({ cms }: { cms: ResolvedCmsBackend }) {
  const { error, isLoading, signIn, signOut, status, user } = useAuth();

  return (
    <TooltipProvider>
      {status === "initializing" ? (
        <div className="grid min-h-screen place-items-center bg-cms-bg text-cms-muted" role="status">
          Loading…
        </div>
      ) : user ? (
        cms.mode === "rest" ? (
          <ClientWorkspaces cms={cms} key={user.id} onSignOut={signOut} user={user} />
        ) : (
          <CmsBackendProvider backend={cms.backend}>
            <CmsWorkspace onSignOut={signOut} user={user} />
          </CmsBackendProvider>
        )
      ) : (
        <LoginScreen error={error} isLoading={isLoading} onSignIn={signIn} />
      )}
    </TooltipProvider>
  );
}
