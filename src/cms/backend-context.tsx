/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { ApiFetch } from "@three-acts/sdk/auth";
import { apiFetch as defaultApiFetch } from "../lib/api-client";
import type { ClientSite, ClientWorkspace } from "./resolve-backend";
import type { CmsBackend } from "./types";

type CmsBackendConnection = {
  backend: CmsBackend;
  apiFetch: ApiFetch;
  site?: ClientSite;
  workspace?: ClientWorkspace;
  onSiteAddress?: (origin: string | null) => void;
};

const CmsBackendContext = createContext<CmsBackendConnection | null>(null);

export function CmsBackendProvider({
  apiFetch = defaultApiFetch,
  backend,
  children,
  onSiteAddress,
  site,
  workspace
}: Omit<CmsBackendConnection, "apiFetch"> & { apiFetch?: ApiFetch; children: ReactNode }) {
  return <CmsBackendContext.Provider value={{ backend, apiFetch, site, workspace, onSiteAddress }}>{children}</CmsBackendContext.Provider>;
}

export function useCmsConnection(): CmsBackendConnection {
  const connection = useContext(CmsBackendContext);
  if (!connection) throw new Error("CMS connection requires CmsBackendProvider.");
  return connection;
}

/** Standalone controls can still upload when no site library is mounted. */
export function useOptionalCmsBackend(): CmsBackend | undefined {
  return useContext(CmsBackendContext)?.backend;
}

export function useCmsBackend(): CmsBackend {
  return useCmsConnection().backend;
}

/** undefined keeps the legacy preview host, and an empty string renders a relative preview. */
export function useClientSiteOrigin(): string | undefined {
  const connection = useContext(CmsBackendContext);
  const usesLegacyPreview = connection?.workspace?.key === "default" && connection.site?.slug === "main";
  return connection?.site?.siteUrl ?? (connection?.site && !usesLegacyPreview ? "" : undefined);
}
