import { createAuthClient } from "@three-acts/auth";
import type { ApiFetch, AuthClient } from "@three-acts/auth";
import { apiFetch, createSiteApiFetch } from "../lib/api-client";
import { mockAuthClient } from "../auth/mock-auth-client";
import { sessionStore } from "../auth/session-store";
import { lazyMockCmsBackend } from "./lazy-mock-backend";
import { createRestCmsBackend } from "./rest-backend";
import type { CmsBackend } from "./types";

export type ClientSite = {
  slug: string;
  name: string;
  siteUrl?: string;
  previewImageUrl?: string;
};

export type ClientWorkspace = {
  slug: string;
  name: string;
  sites: ClientSite[];
};

type WorkspaceSummary = Omit<ClientWorkspace, "sites"> & {
  sites?: ClientSite[];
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
  openSite: (workspace: ClientWorkspace, site: ClientSite, editorId: string) => WorkspaceConnection;
};

export type ResolvedCmsBackend = RestCms | {
  mode: "mock";
  authClient: AuthClient;
  backend: CmsBackend;
};

/** Auth and workspace discovery share an unscoped client. Editing uses a new client for each site. */
export function resolveCmsBackend(): ResolvedCmsBackend {
  const value = import.meta.env.VITE_CMS_BACKEND;

  if (value === "rest") {
    return {
      mode: "rest",
      authClient: createAuthClient({ apiFetch, store: sessionStore, scope: "cms" }),
      async listWorkspaces(signal) {
        const summaries = await apiFetch<WorkspaceSummary[]>("/cms/workspaces", { signal });
        // Older APIs expose the main site directly on each workspace.
        return summaries.map(({ slug, name, sites, siteUrl, previewImageUrl }) => ({
          slug,
          name,
          sites: sites ?? [{ slug: "main", name: "Main website", siteUrl, previewImageUrl }]
        }));
      },
      openSite: (workspace, site, editorId) => {
        const siteFetch = createSiteApiFetch(workspace.slug, site.slug, editorId);
        return { apiFetch: siteFetch, backend: createRestCmsBackend({ apiFetch: siteFetch }) };
      }
    };
  }

  if (value && value !== "mock") {
    console.warn(`Unknown VITE_CMS_BACKEND "${value}" — falling back to the mock backend.`);
  }

  return { mode: "mock", backend: lazyMockCmsBackend, authClient: mockAuthClient };
}
