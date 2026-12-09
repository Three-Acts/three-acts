export const WORKSPACES_PATH = "/workspaces";

export function workspacePath(slug: string): string {
  return `${WORKSPACES_PATH}/${slug}`;
}

export function workspaceFromPath(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "");
  if (!path || path === WORKSPACES_PATH) return null;
  return path.startsWith(`${WORKSPACES_PATH}/`) ? path.slice(WORKSPACES_PATH.length + 1) : path;
}
