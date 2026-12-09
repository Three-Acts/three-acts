import { AsyncLocalStorage } from "node:async_hooks";
import type { VercelRequest } from "@vercel/node";
import { ApiError } from "./http";

type Workspace = { slug: string; name: string; members: string[]; siteUrl?: string; previewImageUrl?: string };

const slugFormat = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const context = new AsyncLocalStorage<Workspace | undefined>();
const legacy: Workspace = { slug: "default", name: "Workspace", members: [] };
let cached: { raw: string; hosted: boolean; workspaces: Workspace[] } | undefined;

export function workspacesEnabled(): boolean {
  return Boolean(process.env.CMS_WORKSPACES);
}

export function isHosted(): boolean {
  return Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === "production");
}

function workspaceWebUrl(value: unknown, hosted: boolean): URL {
  if (typeof value !== "string") throw new Error("invalid workspace URL");

  const url = new URL(value);
  const loopback = url.hostname === "localhost" || url.hostname === "[::1]" || /^127(?:\.\d{1,3}){3}$/.test(url.hostname);
  const localHttp = !hosted && url.protocol === "http:" && loopback;
  if ((url.protocol !== "https:" && !localHttp) || url.username || url.password) throw new Error("invalid workspace URL");
  return url;
}

function registry(): Workspace[] {
  const raw = process.env.CMS_WORKSPACES;
  if (!raw) return [legacy];
  const hosted = isHosted();
  if (cached?.raw === raw && cached.hosted === hosted) return cached.workspaces;

  try {
    const workspaces = JSON.parse(raw) as Workspace[];
    if (!Array.isArray(workspaces) || !workspaces.length) throw new Error("empty registry");
    const slugs = new Set<string>();
    const databases = new Set<string>();
    const serviceKeys = new Set<string>();
    for (const workspace of workspaces) {
      if (
        typeof workspace.slug !== "string" || workspace.slug.length > 48 || !slugFormat.test(workspace.slug) ||
        slugs.has(workspace.slug) || typeof workspace.name !== "string" || !workspace.name.trim() ||
        !Array.isArray(workspace.members) ||
        workspace.members.some((email) => typeof email !== "string" || !email.includes("@"))
      ) {
        throw new Error("invalid workspace");
      }

      if (workspace.siteUrl !== undefined && workspaceWebUrl(workspace.siteUrl, hosted).origin !== workspace.siteUrl) {
        throw new Error("invalid site origin");
      }
      if (workspace.previewImageUrl !== undefined) {
        workspace.previewImageUrl = workspaceWebUrl(workspace.previewImageUrl, hosted).href;
      }

      const url = workspaceEnv("SUPABASE_URL", workspace);
      const key = workspaceEnv("SUPABASE_SERVICE_ROLE_KEY", workspace);
      if (Boolean(url) !== Boolean(key) || (hosted && !url)) throw new Error("invalid database configuration");
      if (url && key) {
        const database = new URL(url);
        if (
          (database.protocol !== "https:" && (hosted || database.protocol !== "http:")) ||
          database.username || database.password || database.pathname !== "/" || database.search || database.hash
        ) throw new Error("invalid database URL");
        if (databases.has(database.origin) || (hosted && serviceKeys.has(key))) throw new Error("database is shared");
        databases.add(database.origin);
        serviceKeys.add(key);
      }

      slugs.add(workspace.slug);
      workspace.members = workspace.members.map((email) => email.trim().toLowerCase());
    }
    cached = { raw, hosted, workspaces };
    return workspaces;
  } catch {
    throw new ApiError(503, "workspaces_unconfigured", "Check the server's workspace, database, and site configuration.");
  }
}

export function currentWorkspace(): Workspace | undefined {
  return context.getStore();
}

/** Workspace settings are independent. The reserved default workspace uses the existing deployment's env. */
export function workspaceEnv(name: string, workspace = currentWorkspace()): string | undefined {
  if (!workspace || workspace.slug === "default") return process.env[name];
  const prefix = workspace.slug.replaceAll("-", "_").toUpperCase();
  return process.env[`WORKSPACE_${prefix}_${name}`];
}

export function editorWorkspaces(email: string) {
  return registry()
    .filter((workspace) => !workspacesEnabled() || workspace.members.includes(email.toLowerCase()))
    .map(({ slug, name, siteUrl, previewImageUrl }) => ({ slug, name, siteUrl, previewImageUrl }));
}

export function requireWorkspace(): Workspace {
  const workspace = currentWorkspace();
  if (!workspace) throw new ApiError(400, "workspace_required", "Select a client workspace.");
  return workspace;
}

export function withWorkspace(
  request: VercelRequest,
  required: boolean,
  run: () => void | Promise<void>
): void | Promise<void> {
  const slug = request.headers["x-workspace"];
  if (slug === undefined && !required) return context.run(undefined, run);
  if (slug === undefined && workspacesEnabled()) {
    throw new ApiError(400, "workspace_required", "Select a client workspace.");
  }
  const workspace = registry().find((candidate) => candidate.slug === (slug ?? legacy.slug));
  if (!workspace) throw new ApiError(404, "workspace_not_found", "Workspace not found.");
  return context.run(workspace, run);
}
