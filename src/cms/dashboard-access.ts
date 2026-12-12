import { ApiRequestError } from "@three-acts/sdk";
import { useMemo } from "react";
import { isEditorLocked } from "../auth/editor-lock";
import type { AgencyClient } from "./agency-client";
import type { WorkspaceDirectory } from "../screens/workspaces-dashboard";

/** Visibility and focus usually arrive together. During a lock, wait for the
 * same editor to prove their scope again before starting any protected read. */
export function listenForAccessChecks(check: () => void, refused = check) {
  let frame = 0;
  const onReturn = () => {
    cancelAnimationFrame(frame);
    if (!document.hidden && !isEditorLocked()) frame = requestAnimationFrame(check);
  };
  window.addEventListener("editor-session-restored", check);
  window.addEventListener("site-access-refused", refused);
  window.addEventListener("focus", onReturn);
  document.addEventListener("visibilitychange", onReturn);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("editor-session-restored", check);
    window.removeEventListener("site-access-refused", refused);
    window.removeEventListener("focus", onReturn);
    document.removeEventListener("visibilitychange", onReturn);
  };
}

export function useDashboardAgency(agency: AgencyClient, refresh: () => void) {
  return useMemo(() => observeDashboardRefusals(agency, refresh), [agency, refresh]);
}

/** Agency reads and writes both conceal lost access behind 404. This observer
 * belongs to the dashboard only. Directory refreshes use the original client. */
export function observeDashboardRefusals(agency: AgencyClient, refresh: () => void): AgencyClient {
  const watched = { ...agency };
  for (const name of Object.keys(agency) as (keyof AgencyClient)[]) {
    const method = agency[name];
    if (!method) continue;
    (watched as Record<string, unknown>)[name] = async (...args: unknown[]) => {
      try {
        return await (method as (...args: unknown[]) => Promise<unknown>).apply(agency, args);
      } catch (error) {
        if (error instanceof ApiRequestError && (error.status === 403 || error.status === 404 || error.status === 410)) refresh();
        throw error;
      }
    };
  }
  return watched;
}

/** A refusal followed by a failed refresh isn't a verified role. Keep the
 * mounted read-only page and its draft until a fresh directory is available. */
export function suspendManagement(directory: WorkspaceDirectory): WorkspaceDirectory {
  if (directory.status !== "ready") return directory;
  const me = directory.me;
  return {
    ...directory,
    me: me && {
      ...me,
      capabilities: { ...me.capabilities, manageTeam: false, manageWorkspaces: false, editSettings: false, transferOwnership: false }
    },
    workspaces: directory.workspaces.map((workspace) => ({
      ...workspace,
      capabilities: { ...workspace.capabilities, manageSites: false, manageMembers: false, invite: false, editSettings: false, delete: false }
    }))
  };
}
