export const WORKSPACES_PATH = "/workspaces";

export function workspacePath(workspace: string): string {
  return `${WORKSPACES_PATH}/${workspace}`;
}

export function sitePath(workspace: string, site: string): string {
  return `${workspacePath(workspace)}/${site}`;
}

type WorkspaceRoute =
  | { type: "directory" }
  | { type: "workspace"; workspaceSlug: string }
  | { type: "editor"; workspaceSlug: string; siteSlug: string }
  | { type: "invalid" };

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function workspaceRoute(pathname: string): WorkspaceRoute {
  const path = pathname.replace(/\/+$/, "");
  if (!path || path === WORKSPACES_PATH) return { type: "directory" };
  if (!path.startsWith(`${WORKSPACES_PATH}/`)) return { type: "invalid" };

  const slugs = path.slice(WORKSPACES_PATH.length + 1).split("/");
  if (slugs.length > 2 || slugs.some((slug) => !slugPattern.test(slug))) return { type: "invalid" };
  const [workspaceSlug, siteSlug] = slugs;
  return siteSlug ? { type: "editor", workspaceSlug, siteSlug } : { type: "workspace", workspaceSlug };
}
