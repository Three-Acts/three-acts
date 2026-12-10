import { useAuth } from "@three-acts/auth/react";
import { TooltipProvider } from "./components/atoms";
import type { ResolvedCmsBackend } from "./cms/resolve-backend";
import { ClientWorkspaces } from "./screens/client-workspaces";
import { LoginLoadingScreen, LoginScreen } from "./screens/login-screen";

export function App({ cms }: { cms: ResolvedCmsBackend }) {
  const { error, isLoading, signIn, signOut, status, user } = useAuth();

  return (
    <TooltipProvider>
      {status === "initializing" ? (
        <LoginLoadingScreen />
      ) : user ? (
        <ClientWorkspaces cms={cms} key={user.id} onSignOut={signOut} user={user} />
      ) : (
        <LoginScreen error={error} isLoading={isLoading} onSignIn={signIn} />
      )}
    </TooltipProvider>
  );
}
