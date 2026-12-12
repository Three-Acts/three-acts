import { useEffect, useState } from "react";
import type { InvitationPreview } from "@three-acts/authoring/agency";
import type { Session } from "@three-acts/sdk/auth";
import { useAuth } from "@three-acts/sdk/auth/react";
import { TooltipProvider } from "./components/atoms";
import type { ResolvedCmsBackend } from "./cms/resolve-backend";
import { invitationToken, WORKSPACES_PATH } from "./cms/workspace-paths";
import { EditorSession } from "./screens/editor-session";
import { EditorPassword } from "./screens/editor-password";
import { InvitationScreen } from "./screens/invitation-screen";
import { LoginLoadingScreen } from "./screens/login-screen";

export function App({ cms }: { cms: ResolvedCmsBackend }) {
  const { signOut, status, user } = useAuth();
  // An invitation link opens its own screen, signed in or not.
  const [invitation, setInvitation] = useState(() => invitationToken(window.location));
  const [recoveryLink, setRecoveryLink] = useState(0);
  const recovering = window.location.pathname.replace(/\/+$/, "") === "/editor-password";
  const [joined, setJoined] = useState<string>();

  // Pasting a second link into the same tab only changes the fragment.
  useEffect(() => {
    const follow = () => {
      if (recovering) setRecoveryLink((generation) => generation + 1);
      else setInvitation(invitationToken(window.location));
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [recovering]);

  function leaveInvitation() {
    window.history.replaceState(null, "", WORKSPACES_PATH);
    setInvitation(undefined);
  }

  async function accepted(session: Session, preview: InvitationPreview) {
    // Someone else signed in on this browser hands over to the invited person.
    if (user && user.id !== session.user.id) await signOut().catch(() => undefined);
    cms.adoptSession(session);
    setJoined(preview.joining);
    leaveInvitation();
  }

  async function signOutAndForget() {
    setJoined(undefined);
    await signOut();
  }

  return (
    <TooltipProvider>
      {recovering ? (
        <EditorPassword key={recoveryLink} />
      ) : invitation !== undefined ? (
        <InvitationScreen agency={cms.agency} key={invitation} onAccepted={accepted} onLeave={leaveInvitation} signedInAs={user?.email} token={invitation} />
      ) : status === "initializing" ? (
        <LoginLoadingScreen />
      ) : (
        <EditorSession cms={cms} joined={joined} onSignOut={signOutAndForget} />
      )}
    </TooltipProvider>
  );
}
