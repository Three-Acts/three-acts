import type { ApiFetch } from "@three-acts/auth";
import { ApiRequestError, createApiClient } from "@three-acts/utils";
import { sessionStore } from "../auth/session-store";

const baseUrl = import.meta.env?.VITE_API_URL;

export const apiFetch = createApiClient({ baseUrl, getAuthToken: () => sessionStore.getToken() }).apiFetch;

export function createSiteApiFetch(workspace: string, site: string, editorId: string): ApiFetch {
  const client = createApiClient({
    baseUrl,
    getAuthToken: () => {
      const session = sessionStore.getState();
      if (session?.user.id !== editorId) {
        throw new ApiRequestError("api", "unauthorized", "Sign in to open this workspace.", 401);
      }
      return session.token;
    }
  });

  return (path, init) => {
    const headers = Object.fromEntries(new Headers(init?.headers));
    headers["x-workspace"] = workspace;
    headers["x-site"] = site;
    return client.apiFetch(path, { ...init, headers });
  };
}
