import { createAuthClient } from "@three-acts/auth";
import type { ApiFetch, AuthClient } from "@three-acts/auth";
import { apiFetch, createWorkspaceApiFetch } from "../lib/api-client";
import { mockAuthClient } from "../auth/mock-auth-client";
import { sessionStore } from "../auth/session-store";
import { lazyMockCmsBackend } from "./lazy-mock-backend";
import { createRestCmsBackend } from "./rest-backend";
import type { CmsBackend } from "./types";

export type ClientWorkspace = {
  slug: string;
  name: string;
  siteUrl?: string;
  previewImageUrl?: string;
};

type WorkspaceConnection = {
  backend: CmsBackend;
  apiFetch: ApiFetch;
};

export type RestCms = {
  mode: "rest";
  authClient: AuthClient;
  listWorkspaces: (signal: AbortSignal) => Promise<ClientWorkspace[]>;
  openWorkspace: (workspace: ClientWorkspace, editorId: string) => WorkspaceConnection;
};

export type ResolvedCmsBackend = RestCms | {
  mode: "mock";
  authClient: AuthClient;
  backend: CmsBackend;
};

/** Auth and workspace discovery share an unscoped client. Editing uses a new client for each workspace. */
export function resolveCmsBackend(): ResolvedCmsBackend {
  const value = import.meta.env.VITE_CMS_BACKEND;

  if (value === "rest") {
    return {
      mode: "rest",
      authClient: createAuthClient({ apiFetch, store: sessionStore, scope: "cms" }),
      listWorkspaces: (signal) => apiFetch("/cms/workspaces", { signal }),
      openWorkspace: (workspace, editorId) => {
        const workspaceFetch = createWorkspaceApiFetch(workspace.slug, editorId);
        return { apiFetch: workspaceFetch, backend: createRestCmsBackend({ apiFetch: workspaceFetch }) };
      }
    };
  }

  if (value && value !== "mock") {
    console.warn(`Unknown VITE_CMS_BACKEND "${value}" — falling back to the mock backend.`);
  }

  return { mode: "mock", backend: lazyMockCmsBackend, authClient: mockAuthClient };
}
