/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { ApiFetch } from "@three-acts/auth";
import { apiFetch as defaultApiFetch } from "../lib/api-client";
import type { ClientWorkspace } from "./resolve-backend";
import type { CmsBackend } from "./types";

type CmsBackendConnection = {
  backend: CmsBackend;
  apiFetch: ApiFetch;
  workspace?: ClientWorkspace;
};

const CmsBackendContext = createContext<CmsBackendConnection | null>(null);

export function CmsBackendProvider({
  apiFetch = defaultApiFetch,
  backend,
  children,
  workspace
}: Omit<CmsBackendConnection, "apiFetch"> & { apiFetch?: ApiFetch; children: ReactNode }) {
  return <CmsBackendContext.Provider value={{ backend, apiFetch, workspace }}>{children}</CmsBackendContext.Provider>;
}

export function useCmsConnection(): CmsBackendConnection {
  const connection = useContext(CmsBackendContext);
  if (!connection) throw new Error("CMS connection requires CmsBackendProvider.");
  return connection;
}

export function useCmsBackend(): CmsBackend {
  return useCmsConnection().backend;
}

/** undefined keeps the legacy preview host, and an empty string renders a relative preview. */
export function useClientSiteOrigin(): string | undefined {
  const workspace = useContext(CmsBackendContext)?.workspace;
  return workspace?.siteUrl ?? (workspace && workspace.slug !== "default" ? "" : undefined);
}
