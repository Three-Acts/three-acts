import { useEffect, useMemo, useRef, useState } from "react";
import { useCmsBackend } from "../../../cms/backend-context";
import type { CmsCollectionSummary, CmsRecord, CmsRecordValue, ImportUpdateResult, PageRouteManifest } from "../../../cms/types";
import { useSettingsRecord } from "../../../hooks/use-settings-record";
import { readSiteDefaults, text } from "./seo";
import type { SiteDefaults } from "./seo";

/** Static pages sort by path, so "/" leads and nested paths sit under their parent. */
function sortPages(records: CmsRecord[]): CmsRecord[] {
  return [...records].sort((a, b) => text(a.values, "pagePath").localeCompare(text(b.values, "pagePath")));
}

type UsePageSettingsOptions = {
  initialRecordId?: string;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: () => void;
};

/**
 * Data logic for the Page settings view: the page list and selection, plus
 * the read-only site defaults the form's fallbacks and previews render from.
 * Editing the selected page (draft, dirty tracking, saves, conflicts,
 * uploads) is the shared `useSettingsRecord`.
 */
export function usePageSettings(collection: CmsCollectionSummary, { initialRecordId, onDirtyChange, onSaved }: UsePageSettingsOptions) {
  const { data } = useCmsBackend();
  const record = useSettingsRecord({ collection, onDirtyChange, onSaved });
  const { lastSaved, load, reportError } = record;
  const [loadedPages, setPages] = useState<CmsRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pagesFailed, setPagesFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [manifest, setManifest] = useState<PageRouteManifest | null>(null);
  const [routeStatus, setRouteStatus] = useState<"checking" | "ready" | "failed" | "unconfigured">("checking");
  const [refresh, setRefresh] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(false);
  const createRequest = useRef<symbol | null>(null);
  const [siteRecord, setSiteRecord] = useState<CmsRecord | null>(null);
  const [hasSiteSettings, setHasSiteSettings] = useState(false);

  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  });

  useEffect(() => {
    let isMounted = true;

    data
      .listRecords(collection.id)
      .then(({ records }) => {
        if (!isMounted) {
          return;
        }

        const sorted = sortPages(records);
        setPagesFailed(false);
        setPages(sorted);
        const selected = initialRecordId ? sorted.find(({ id }) => id === initialRecordId) : sorted[0];
        load(selected ?? null);
        if (initialRecordId && !selected) reportError(new Error("Reopen Publish to see the latest changes."), "This page is no longer available");
      })
      .catch(() => {
        if (isMounted) {
          setPagesFailed(true);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
      createRequest.current = null;
    };
  }, [collection.id, data, initialRecordId, load, reload, reportError]);

  // A slow deployment must never delay existing records or replace an open draft.
  useEffect(() => {
    let active = true;
    data.listRecords(collection.id, { pageRoutes: true, limit: 1 })
      .then(({ pageRoutes }) => {
        if (!active) return;
        setManifest(pageRoutes ?? null);
        setRouteStatus(pageRoutes ? "ready" : "unconfigured");
      })
      .catch(() => {
        if (active) setRouteStatus("failed");
      });
    return () => { active = false; };
  }, [collection.id, data, refresh]);

  function refreshRoutes() {
    setAddError(false);
    setRouteStatus("checking");
    setRefresh((counter) => counter + 1);
  }

  function retryPages() {
    setIsLoading(true);
    setPagesFailed(false);
    setReload((counter) => counter + 1);
  }

  // The list shows the selected page as last saved, so saves and reloads
  // (status pill, name, path) appear without refetching.
  const pages = useMemo(
    () => sortPages(loadedPages.map((page) => (lastSaved && page.id === lastSaved.id ? lastSaved : page))),
    [lastSaved, loadedPages]
  );

  // Site settings are read-only here: they only feed the title template,
  // default description/image placeholders and the previews. A registry
  // without a site-settings singleton is fine — everything falls back to empty.
  useEffect(() => {
    let isMounted = true;

    data
      .listCollections()
      .then(async (collections) => {
        const site = collections.find((candidate) => candidate.settingsView === "site");
        if (!site) {
          return;
        }

        const { records } = await data.listRecords(site.id, { limit: 1 });
        if (isMounted) {
          setHasSiteSettings(true);
          setSiteRecord(records[0] ?? null);
        }
      })
      .catch(() => {
        // Previews degrade to the page's own values; not worth a toast.
      });

    return () => {
      isMounted = false;
    };
  }, [data]);

  const site: SiteDefaults = useMemo(() => {
    const defaults = readSiteDefaults(siteRecord);
    return manifest ? { ...defaults, titleTemplate: manifest.titleTemplate, canonicalOrigin: manifest.canonicalOrigin } : defaults;
  }, [siteRecord, manifest]);

  const missing = useMemo(() => {
    if (isLoading || pagesFailed) return [];
    const saved = new Set(pages.map((page) => text(page.values, "pagePath")));
    return manifest?.routes.filter(({ path }) => !saved.has(path)) ?? [];
  }, [isLoading, manifest, pages, pagesFailed]);
  const selectedRoute = missing.find(({ path }) => path === selectedPath);

  function selectPage(pageId: string | null, path: string | null = null) {
    // Commit the outgoing page's saved copy before `lastSaved` moves on.
    setPages(pages);
    setSelectedPath(path);
    setAddError(false);
    load(pageId ? (pages.find((page) => page.id === pageId) ?? null) : null);
  }

  async function createPage() {
    if (!selectedRoute || addError || routeStatus !== "ready" || createRequest.current) return;
    const request = Symbol();
    createRequest.current = request;
    setAdding(true);
    setAddError(false);
    const pagePath = selectedRoute.path;
    try {
      const created = await data.createRecord(collection.id, { pageName: selectedRoute.title, pagePath }).catch(async () => {
        // Another editor may have added it, or our response may have been lost.
        const { records } = await data.listRecords(collection.id);
        return records.find((row) => row.values.pagePath === pagePath);
      });
      if (createRequest.current !== request) return;
      if (!created) {
        setAddError(true);
        return;
      }
      setPages([...pages, created]);
      setSelectedPath(null);
      load(created);
      onSavedRef.current();
      return created.id;
    } catch {
      if (createRequest.current === request) setAddError(true);
    } finally {
      if (createRequest.current === request) {
        setAdding(false);
        createRequest.current = null;
      }
    }
  }

  async function deletePage() {
    const deletedId = record.draft?.id;
    if (!deletedId) {
      return;
    }

    try {
      await data.deleteRecord(collection.id, deletedId);
      const index = pages.findIndex((page) => page.id === deletedId);
      const remaining = pages.filter((page) => page.id !== deletedId);
      setPages(remaining);
      load(remaining[Math.min(Math.max(index, 0), remaining.length - 1)] ?? null);
      onSavedRef.current();
    } catch (error) {
      reportError(error, "Couldn’t delete this page");
    }
  }

  /**
   * Updates the pages a CSV's rows match by URL (see ImportUpdateResult) and
   * shows the result: the list and the open page take the new values.
   */
  async function importPages(rows: Array<Record<string, CmsRecordValue>>): Promise<ImportUpdateResult> {
    const openId = record.draft?.id;
    let result: ImportUpdateResult;
    try {
      result = await data.importUpdates(collection.id, "pagePath", rows);
    } catch (error) {
      // Pages save one by one, so some may have changed before the failure: show what's stored now.
      try {
        const next = sortPages((await data.listRecords(collection.id)).records);
        setPages(next);
        load(next.find((page) => page.id === openId) ?? next[0] ?? null);
        onSavedRef.current();
      } catch {
        // The list catches up on its next load.
      }
      throw error;
    }
    const updated = new Map(result.records.map((page) => [page.id, page]));
    const next = pages.map((page) => updated.get(page.id) ?? page);
    setPages(next);
    load(next.find((page) => page.id === openId) ?? next[0] ?? null);
    if (result.records.length) onSavedRef.current();
    return result;
  }

  return {
    ...record,
    adding,
    addError,
    createPage,
    deletePage,
    importPages,
    hasSiteSettings,
    isLoading,
    manifest,
    missing,
    pages,
    pagesFailed,
    refreshRoutes,
    retryPages,
    routeStatus,
    selectPage,
    selectedPath,
    selectedRoute,
    selectedId: record.draft?.id ?? null,
    site
  };
}
