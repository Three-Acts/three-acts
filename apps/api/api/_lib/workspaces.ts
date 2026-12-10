import { AsyncLocalStorage } from "node:async_hooks";
import type { VercelRequest } from "@vercel/node";
import { ApiError } from "./http";

type Site = { slug: string; name: string; siteUrl?: string; previewImageUrl?: string };
type Workspace = { slug: string; name: string; members: string[]; sites: Site[] };
type WorkspaceConfig = Omit<Workspace, "sites"> & Partial<Pick<Site, "siteUrl" | "previewImageUrl">> & { sites?: Site[] };
type Scope = { workspace: Workspace; site: Site };

export const MAIN_SITE_SLUG = "main";
const DEFAULT_WORKSPACE = "default";
const slugFormat = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const context = new AsyncLocalStorage<Scope | undefined>();
const legacy: Workspace = {
  slug: DEFAULT_WORKSPACE,
  name: "Workspace",
  members: [],
  sites: [{ slug: MAIN_SITE_SLUG, name: "Workspace" }]
};
let cached: { raw: string; hosted: boolean; workspaces: Workspace[] } | undefined;

export function workspacesEnabled(): boolean {
  return Boolean(process.env.CMS_WORKSPACES);
}

export function isHosted(): boolean {
  return Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === "production");
}

function isSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 48 && slugFormat.test(value);
}

function workspaceWebUrl(value: unknown, hosted: boolean): URL {
  if (typeof value !== "string") throw new Error("invalid workspace URL");

  const url = new URL(value);
  const loopback = url.hostname === "localhost" || url.hostname === "[::1]" || /^127(?:\.\d{1,3}){3}$/.test(url.hostname);
  const localHttp = !hosted && url.protocol === "http:" && loopback;
  if ((url.protocol !== "https:" && !localHttp) || url.username || url.password) throw new Error("invalid workspace URL");
  return url;
}

function environmentPrefix(workspaceSlug: string, siteSlug: string): string {
  const workspace = workspaceSlug.replaceAll("-", "_").toUpperCase();
  if (siteSlug === MAIN_SITE_SLUG) return workspaceSlug === DEFAULT_WORKSPACE ? "" : `WORKSPACE_${workspace}_`;
  const site = siteSlug.replaceAll("-", "_").toUpperCase();
  // Slugs never produce consecutive underscores, so this cannot overlap a main-site prefix.
  return `WORKSPACE_${workspace}__SITE_${site}_`;
}

function workspaceSites(config: WorkspaceConfig, hosted: boolean): Site[] {
  const mainMetadata = { siteUrl: config.siteUrl, previewImageUrl: config.previewImageUrl };
  const sites = config.sites === undefined
    ? [{ slug: MAIN_SITE_SLUG, name: config.name, ...mainMetadata }]
    : config.sites;

  if (!Array.isArray(sites)) throw new Error("invalid workspace sites");
  const slugs = new Set<string>();
  return sites.map((site) => {
    if (!isSlug(site.slug) || slugs.has(site.slug) || typeof site.name !== "string" || !site.name.trim()) {
      throw new Error("invalid or duplicate site");
    }
    slugs.add(site.slug);
    const main = site.slug === MAIN_SITE_SLUG;
    const siteUrl = main && site.siteUrl === undefined ? mainMetadata.siteUrl : site.siteUrl;
    const previewImageUrl = main && site.previewImageUrl === undefined ? mainMetadata.previewImageUrl : site.previewImageUrl;
    if (siteUrl !== undefined && workspaceWebUrl(siteUrl, hosted).origin !== siteUrl) {
      throw new Error("invalid site origin");
    }
    return {
      slug: site.slug,
      name: site.name,
      siteUrl,
      previewImageUrl: previewImageUrl === undefined ? undefined : workspaceWebUrl(previewImageUrl, hosted).href
    };
  });
}

function registry(): Workspace[] {
  const raw = process.env.CMS_WORKSPACES;
  if (!raw) return [legacy];
  const hosted = isHosted();
  if (cached?.raw === raw && cached.hosted === hosted) return cached.workspaces;

  try {
    const configured = JSON.parse(raw) as WorkspaceConfig[];
    if (!Array.isArray(configured) || !configured.length) throw new Error("empty registry");
    const slugs = new Set<string>();
    const databases = new Set<string>();
    const serviceKeys = new Set<string>();
    const workspaces = configured.map((workspace) => {
      if (
        !isSlug(workspace.slug) || slugs.has(workspace.slug) ||
        typeof workspace.name !== "string" || !workspace.name.trim() ||
        !Array.isArray(workspace.members) ||
        workspace.members.some((email) => typeof email !== "string" || !email.includes("@"))
      ) {
        throw new Error("invalid workspace");
      }

      const sites = workspaceSites(workspace, hosted);
      for (const site of sites) {
        const prefix = environmentPrefix(workspace.slug, site.slug);
        const url = process.env[`${prefix}SUPABASE_URL`];
        const key = process.env[`${prefix}SUPABASE_SERVICE_ROLE_KEY`];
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
      }

      slugs.add(workspace.slug);
      return {
        slug: workspace.slug,
        name: workspace.name,
        members: workspace.members.map((email) => email.trim().toLowerCase()),
        sites
      };
    });
    cached = { raw, hosted, workspaces };
    return workspaces;
  } catch {
    throw new ApiError(503, "workspaces_unconfigured", "Check the server's workspace, database, and site configuration.");
  }
}

export function currentWorkspace(): Workspace | undefined {
  return context.getStore()?.workspace;
}

export function currentSite(): Site | undefined {
  return context.getStore()?.site;
}

export function siteKey(): string {
  return `${currentWorkspace()?.slug ?? DEFAULT_WORKSPACE}/${currentSite()?.slug ?? MAIN_SITE_SLUG}`;
}

/** Main sites preserve legacy settings. Additional sites have independent credentials and deploy hooks. */
export function workspaceEnv(name: string): string | undefined {
  const prefix = environmentPrefix(currentWorkspace()?.slug ?? DEFAULT_WORKSPACE, currentSite()?.slug ?? MAIN_SITE_SLUG);
  return process.env[`${prefix}${name}`];
}

export function editorWorkspaces(email: string) {
  return registry()
    .filter((workspace) => !workspacesEnabled() || workspace.members.includes(email.toLowerCase()))
    .map(({ slug, name, sites }) => ({ slug, name, sites }));
}

export function requireWorkspace(): Workspace {
  const workspace = currentWorkspace();
  if (!workspace) throw new ApiError(400, "workspace_required", "Select a client workspace.");
  return workspace;
}

export function withWorkspace(
  request: Pick<VercelRequest, "headers">,
  required: boolean,
  run: () => void | Promise<void>
): void | Promise<void> {
  const workspaceSlug = request.headers["x-workspace"];
  const siteSlug = request.headers["x-site"];
  if (workspaceSlug === undefined && siteSlug === undefined && !required) {
    return context.run(undefined, run);
  }
  if (workspaceSlug === undefined && workspacesEnabled()) {
    throw new ApiError(400, "workspace_required", "Select a client workspace.");
  }
  const workspace = registry().find((candidate) => candidate.slug === (workspaceSlug ?? DEFAULT_WORKSPACE));
  if (!workspace) throw new ApiError(404, "workspace_not_found", "Workspace not found.");

  const site = workspace.sites.find((candidate) => candidate.slug === (siteSlug ?? MAIN_SITE_SLUG));
  if (!site) throw new ApiError(404, "site_not_found", "Site not found in this workspace.");

  return context.run({ workspace, site }, run);
}
