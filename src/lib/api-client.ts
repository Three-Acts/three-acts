import type { ApiFetch } from "@three-acts/sdk/auth";
import { ApiRequestError, createApiClient } from "@three-acts/sdk";
import { sessionStore } from "../auth/session-store";

const baseUrl = import.meta.env?.VITE_API_URL;

export const apiFetch = createApiClient({ baseUrl, getAuthToken: () => sessionStore.getToken() }).apiFetch;

export function createSiteApiFetch(workspace: string, site: string, editorId: string): ApiFetch {
  const options = {
    baseUrl,
    workspace,
    site,
    getAuthToken: () => {
      const session = sessionStore.getState();
      if (session?.user.id !== editorId) {
        throw new ApiRequestError("api", "unauthorized", "Sign in to open this workspace.", 401);
      }
      return session.token;
    }
  };
  const standard = createApiClient(options).apiFetch;
  // The API has a 30s budget for collecting the snapshot and building the page.
  const preview = createApiClient({ ...options, timeoutMs: 40_000 }).apiFetch;
  return (path, init) => (path === "/cms/preview" ? preview : standard)(path, init);
}
