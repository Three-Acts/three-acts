import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { Button, NavItem } from "../../atoms";
import * as SitePanel from "../../site/site-panel";
import { text } from "./seo";
import type { usePageSettings } from "./use-page-settings";

type PageListProps = {
  disabled: boolean;
  onSelect: (pageId: string | null, path?: string) => void;
  settings: ReturnType<typeof usePageSettings>;
};

/** The live build can change independently of the editor's working copy. */
export function PageList({ disabled, onSelect, settings }: PageListProps) {
  const { adding, isLoading, manifest, missing, pages, pagesFailed, routeStatus, selectedId, selectedPath } = settings;
  const checking = routeStatus === "checking";
  const build = manifest && new Date(manifest.builtAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const paths = new Set(manifest?.routes.map(({ path }) => path));
  const listed = (present: boolean) => pages.filter((page) => (!manifest || paths.has(text(page.values, "pagePath"))) === present).map((page) => (
    <NavItem active={page.id === selectedId} key={page.id} onSelect={() => onSelect(page.id)}>
      {text(page.values, "pageName") || "Untitled page"}
    </NavItem>
  ));
  const configured = listed(true);
  const retired = listed(false);

  return (
    <SitePanel.Root title="Pages">
      {isLoading ? <SitePanel.Message>Loading pages…</SitePanel.Message> : null}
      {pagesFailed ? (
        <div className="p-2 text-ui text-cms-muted" role="alert">
          Couldn’t load pages.
          <Button className="mt-2" onClick={settings.retryPages}>Try again</Button>
        </div>
      ) : null}
      <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled || adding}>
        {missing.length ? (
          <SitePanel.Group title="Needs settings">
            {missing.map(({ path }) => (
              <NavItem active={path === selectedPath} key={path} onSelect={() => onSelect(null, path)}>
                {path}
              </NavItem>
            ))}
          </SitePanel.Group>
        ) : null}
        {missing.length > 0 && configured.length > 0 ? (
          <SitePanel.Group title="Configured">{configured}</SitePanel.Group>
        ) : <SitePanel.List>{configured}</SitePanel.List>}
        {retired.length ? <SitePanel.Group title="Outside this build">{retired}</SitePanel.Group> : null}
        <div className="mt-3 grid gap-1.5 border-t border-cms-line px-2 pt-3 text-ui leading-4 text-cms-subtle">
          <div className="grid gap-1" role="status">
            {manifest ? <span>{routeStatus === "ready" ? "Live build" : "Last checked build"}<br /><time dateTime={manifest.builtAt}>{build}</time></span> : null}
            {checking ? <span>Checking website routes…</span> : null}
            {routeStatus === "failed" ? <span>Couldn’t check the live website.</span> : null}
            {routeStatus === "unconfigured" ? <span>Connect a verified website to check for new routes.</span> : null}
            {routeStatus === "ready" && !isLoading && !pagesFailed && !missing.length ? (
              <span>{paths.size ? "All routes have settings." : "No editable routes in this build."}</span>
            ) : null}
          </div>
          <Button aria-disabled={checking} className="-ml-2 justify-self-start" onClick={checking ? undefined : settings.refreshRoutes} variant="ghost">
            <ArrowsClockwiseIcon aria-hidden="true" size={14} />
            {routeStatus === "failed" ? "Try again" : "Refresh routes"}
          </Button>
        </div>
      </fieldset>
    </SitePanel.Root>
  );
}
