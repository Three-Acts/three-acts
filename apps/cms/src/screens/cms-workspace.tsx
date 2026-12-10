import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Field } from "@base-ui/react/field";
import { cn } from "@three-acts/utils";
import type { AuthUser } from "@three-acts/auth";
import { collectionRegistry } from "../cms/registry";
import type { CmsCollectionSummary } from "../cms/types";
import { singularize } from "../lib/format";
import { canCreate, hasPublishWorkflow } from "../lib/records";
import { describeDeleteImpact, isReferencedCollection, loadReferenceUses, recordReferenceUses } from "../lib/reference-uses";
import { useCmsBackend } from "../cms/backend-context";
import { ConfirmDialog, focusRing, Select, ToastProvider, useToast } from "../components/atoms";
import { CollectionSidebar, RecordListPane, RecordsToolbar, RecordTable, TopBar } from "../components/workspace";
import type { WorkspaceTab } from "../components/workspace";
import type { SiteSwitcher } from "../components/workspace/top-bar";
import { RecordResultCount, RecordViewOptions } from "../components/workspace/record-filters";
// Not needed for the first paint: settings screens and the CSV import dialog load on demand.
const SiteSettingsView = lazy(() => import("../components/settings").then((module) => ({ default: module.SiteSettingsView })));
const PageSettingsView = lazy(() => import("../components/settings").then((module) => ({ default: module.PageSettingsView })));
const ImportScreen = lazy(() => import("../components/import").then((module) => ({ default: module.ImportScreen })));
const EditorPane = lazy(() => import("./editor-pane"));

const editorFallback = (
  <div aria-busy="true" className="grid min-w-0 flex-1 place-items-center bg-cms-bg p-8 text-center">
    <p className="m-0 text-ui text-cms-subtle" role="status">Loading record…</p>
  </div>
);
import { useCollections, useRecordList, useRecordSession, useWorkspace, useWorkspaceActions, useWorkspaceState, WorkspaceProvider } from "../workspace";
import type { BulkIssue, CollectionsView, RecordListView, RecordSessionView } from "../workspace";
import { NavigationGuardProvider, useNavigationGuard } from "../workspace/navigation";

// Tabs come from the static registry so they don't pop in once the
// collection summaries finish loading.
const availableTabs: WorkspaceTab[] = [
  "cms",
  ...(collectionRegistry.some((collection) => collection.settingsView === "site") ? (["site-settings"] as const) : []),
  ...(collectionRegistry.some((collection) => collection.settingsView === "pages") ? (["page-settings"] as const) : [])
];

/** The tab a link asked for (`#site-settings`), once; the hash is cleared so a reload opens the records. */
function openingTab(): WorkspaceTab {
  const requested = window.location.hash.slice(1);
  if (!requested) return "cms";
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return availableTabs.find((tab) => tab === requested) ?? "cms";
}

/** Below `lg` an open record lets the top bar and collection picker scroll away (only the record header stays pinned). */
const NARROW_QUERY = "(max-width: 1023px)";
function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(NARROW_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function useNarrowViewport() {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW_QUERY).matches, () => false);
}

const settingsFallback = (
  <main className="grid flex-1 place-items-center p-8 text-center" role="status">
    <p className="m-0 text-ui text-cms-subtle">Loading settings…</p>
  </main>
);

/**
 * The CMS workspace. State lives in `WorkspaceProvider` (collections, record
 * list, record session) and navigation safety in `NavigationGuardProvider`;
 * this screen only composes the regions that read them.
 */
type CmsWorkspaceProps = {
  onSignOut: () => Promise<void>;
  onOpenWorkspace?: () => void;
  siteSwitcher?: SiteSwitcher;
  user: AuthUser;
};

export function CmsWorkspace(props: CmsWorkspaceProps) {
  return (
    <ToastProvider>
      <WorkspaceProvider>
        <NavigationGuardProvider>
          <WorkspaceScreen {...props} />
        </NavigationGuardProvider>
      </WorkspaceProvider>
    </ToastProvider>
  );
}

const selectActive = (view: CollectionsView) => view.active;
const selectSettingsCollections = (view: CollectionsView) => view.settingsCollections;
const selectSelectedId = (view: RecordSessionView) => view.selectedId;
const selectHasRecord = (view: RecordSessionView) => view.record !== null;

const skipLinkClass = cn(
  "sr-only z-70 rounded-cms bg-cms-raised px-3 py-2 text-ui font-medium text-cms-text",
  "focus:not-sr-only focus:absolute focus:left-2 focus:top-14 focus:px-3 focus:py-2",
  focusRing
);

function skipTo(event: { preventDefault: () => void }, selector: string) {
  event.preventDefault();
  document.querySelector<HTMLElement>(selector)?.focus();
}

function WorkspaceScreen({ onOpenWorkspace, onSignOut, siteSwitcher, user }: CmsWorkspaceProps) {
  const { actions } = useWorkspace();
  const { guard, isSettingsDirty, setSettingsDirty } = useNavigationGuard();
  const activeCollection = useCollections(selectActive);
  const settingsCollections = useCollections(selectSettingsCollections);
  const selectedRecordId = useRecordSession(selectSelectedId);
  const hasRecord = useRecordSession(selectHasRecord);
  // The dashboard's "Site settings" opens a site with `#site-settings`.
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => openingTab());
  const narrow = useNarrowViewport();
  // Editing on a small screen: the page scrolls as one, so chrome above the record header scrolls away.
  const scrollAway = narrow && activeTab === "cms" && Boolean(selectedRecordId);
  // Bumping the revision remounts a clean settings screen so it re-reads
  // records the publish pipeline just changed.
  const [settingsRevision, setSettingsRevision] = useState(0);
  const siteSettingsCollection = settingsCollections.find((collection) => collection.settingsView === "site");
  const redirectRulesCollection = settingsCollections.find((collection) => collection.settingsView === "redirects");
  const mediaCollection = settingsCollections.find((collection) => collection.settingsView === "media");
  const pageSettingsCollection = settingsCollections.find((collection) => collection.settingsView === "pages");
  const settingsCollection = activeTab === "site-settings" ? siteSettingsCollection : activeTab === "page-settings" ? pageSettingsCollection : undefined;

  // The publish pipeline flips queued records to published server-side, so
  // both the record list and the collection summaries (queued counts, the
  // sidebar's per-collection totals) need a refetch once it settles.
  // Pending edits in the open record are saved before the queue is published.
  const handleBeforePublish = useCallback(() => actions.session.flush(), [actions]);
  const handlePublished = useCallback(() => {
    void actions.list.refresh();
    void actions.collections.refresh();
    if (!isSettingsDirty) setSettingsRevision((revision) => revision + 1);
  }, [actions, isSettingsDirty]);

  function handleTabChange(tab: WorkspaceTab) {
    if (tab === activeTab) return;
    guard(() => setActiveTab(tab));
  }

  function handleSignOutRequest(): Promise<void> {
    guard(() => void onSignOut());
    return Promise.resolve();
  }

  const guardedSwitcher = siteSwitcher && {
    ...siteSwitcher,
    onChange: (slug: string) => guard(() => siteSwitcher.onChange(slug))
  };

  return (
    // scroll-pt: caret and focus scrolling keep content clear of the pinned one-line record header.
    <div className={cn("cms-workspace flex h-dvh flex-col bg-cms-bg text-ui text-cms-text", scrollAway && "scroll-pt-16 overflow-y-auto")}>
      {selectedRecordId && hasRecord && activeTab === "cms" ? (
        <a
          className={skipLinkClass}
          href="#record-editor"
          onClick={(event) => {
            event.preventDefault();
            document.querySelector<HTMLElement>("#record-editor [data-record-heading]")?.focus();
          }}
        >
          Skip to editor
        </a>
      ) : null}
      {!selectedRecordId && activeTab === "cms" && activeCollection ? (
        // The table view: past the top bar and the collection list, to the records and to New.
        <nav aria-label="Skip links" className="contents">
          <a className={skipLinkClass} href="#records" onClick={(event) => skipTo(event, '[role="grid"] [role="row"][tabindex="0"]')}>
            Skip to records
          </a>
          {canCreate(activeCollection) ? (
            <a className={skipLinkClass} href="#records" onClick={(event) => skipTo(event, '[data-toolbar-action="create"]')}>
              Skip to New {singularize(activeCollection.label)}
            </a>
          ) : null}
        </nav>
      ) : null}
      <ErrorToasts />
      <NoticeToasts />
      <BulkIssueToast />
      <TopBar activeTab={activeTab} availableTabs={availableTabs} onBeforePublish={handleBeforePublish} onOpenWorkspace={onOpenWorkspace ? () => guard(onOpenWorkspace) : undefined} onPublished={handlePublished} onSignOut={handleSignOutRequest} onTabChange={handleTabChange} siteSwitcher={guardedSwitcher} user={user} />
      {activeTab === "cms" ? <MobileCollectionPicker /> : null}
      <div className={cn("flex min-h-0", scrollAway ? "flex-none" : "flex-1")}>
        {activeTab === "cms" ? <Sidebar /> : null}

        {activeTab !== "cms" && !settingsCollection ? (
          <main className="grid flex-1 place-items-center p-8 text-center" role="status">
            <p className="m-0 text-ui text-cms-subtle">Loading settings…</p>
          </main>
        ) : settingsCollection ? (
          // Settings tabs take the whole workspace below the top bar; the
          // collections sidebar belongs to the CMS tab only.
          <main className="relative flex min-h-0 min-w-0 flex-1">
            <Suspense fallback={settingsFallback}>
            {activeTab === "page-settings" ? (
              <PageSettingsView
                collection={settingsCollection}
                key={`${settingsCollection.id}-${settingsRevision}`}
                onDirtyChange={setSettingsDirty}
                onSaved={actions.collections.refresh}
              />
            ) : (
              <SiteSettingsView
                collection={settingsCollection}
                key={`${settingsCollection.id}-${settingsRevision}`}
                mediaCollection={mediaCollection}
                onDirtyChange={setSettingsDirty}
                onSaved={actions.collections.refresh}
                redirectCollection={redirectRulesCollection}
              />
            )}
            </Suspense>
          </main>
        ) : activeCollection ? (
          // Clipped so the editor's enter motion (a few px of translate) never widens the page.
          <main className={cn("relative flex min-w-0 flex-1", scrollAway ? "overflow-x-clip" : "min-h-0 overflow-hidden")}>
            <section
              aria-label={`${activeCollection.label} records`}
              className={cn(
                "flex min-h-0 flex-col border-r border-cms-line-strong",
                // Beside an open record the list narrows to a title pane (wider
                // than the sidebar so titles stay readable).
                selectedRecordId ? "hidden w-72 shrink-0 xl:flex" : "min-w-0 flex-1"
              )}
            >
              {selectedRecordId ? <ListPane collection={activeCollection} /> : <CollectionView collection={activeCollection} />}
            </section>

            {selectedRecordId ? (
              <Suspense fallback={editorFallback}>
                <EditorPane hasRecord={hasRecord} />
              </Suspense>
            ) : null}
          </main>
        ) : (
          <main className="grid flex-1 place-items-center p-8 text-center">
            <p className="m-0 text-ui text-cms-subtle">No collections are registered yet. Add one to the Collection Registry to start editing.</p>
          </main>
        )}
      </div>

    </div>
  );
}

/** Surfaces each workspace error once as a toast, then clears it. */
function ErrorToasts() {
  const toast = useToast();
  const { clearError } = useWorkspaceActions();
  const error = useWorkspaceState(selectError);

  useEffect(() => {
    if (!error) return;
    // Base UI's toast `add` flushes synchronously, which React rejects from
    // inside an effect body, so hand it to the next task. Deliberately not
    // cancelled in a cleanup: clearing the error below re-runs this effect,
    // and a cleanup would cancel the toast before it ever showed.
    const message = error;
    window.setTimeout(() => {
      toast.push({ tone: "error", emphasis: "tinted", title: "Something went wrong", description: message, duration: 8000 });
    }, 0);
    // Reset back to null so the next error — even with identical text —
    // is a genuine state transition the toast effect will react to.
    clearError();
  }, [clearError, error, toast]);

  return null;
}

const selectError = (state: { error: string | null }) => state.error;
const selectNotice = (state: { notice: string | null }) => state.notice;

/** Confirms completed actions once ("Deleted “…”", "Exported 2 articles"), then clears. */
function NoticeToasts() {
  const toast = useToast();
  const { clearNotice } = useWorkspaceActions();
  const notice = useWorkspaceState(selectNotice);

  useEffect(() => {
    if (!notice) return;
    const message = notice;
    window.setTimeout(() => {
      toast.push({ tone: "success", title: message, duration: 4000 });
    }, 0);
    clearNotice();
  }, [clearNotice, notice, toast]);

  return null;
}

const selectBulkIssue = (view: RecordListView) => view.bulkIssue;

/**
 * A refused bulk status change, as a persistent error toast (bottom right, over
 * the table rather than pushing it down): which items failed and why — each
 * name opens the item, where its refused fields can be completed — and the
 * option to go ahead with the others. It stays until dismissed; dismissing it,
 * or starting another bulk change, clears the issue.
 */
function BulkIssueToast() {
  const toast = useToast();
  const { guard } = useNavigationGuard();
  const { list, session } = useWorkspaceActions();
  const issue = useRecordList(selectBulkIssue);
  const toastId = useRef<string | null>(null);
  const latest = useRef(issue);

  useEffect(() => {
    latest.current = issue;
    // Base UI's toast calls flush synchronously, which React rejects inside an
    // effect body, so they run on the next task (see ErrorToasts).
    if (!issue) {
      const id = toastId.current;
      toastId.current = null;
      if (id) window.setTimeout(() => toast.dismiss(id), 0);
      return;
    }
    const verbs = bulkVerbs[issue.status];
    const total = issue.records.length + issue.otherIds.length;
    const openRecord = (recordId: string) => {
      const refused = issue.records.find((record) => record.id === recordId);
      guard(() => {
        if (refused) session.setPendingStatusIssue(recordId, { action: issue.status, message: refused.message, fields: refused.fields ?? [] });
        session.select(recordId);
      });
    };
    const options = {
      tone: "error" as const,
      emphasis: "tinted" as const,
      title: issue.records.length ? `${verbs.cant} ${issue.records.length} of ${total}. Nothing was changed.` : `${verbs.cant} the selected items.`,
      description: issue.records.length ? undefined : `${issue.message} Nothing was changed.`,
      content: issue.records.length ? <RefusedRecords onOpen={openRecord} records={issue.records} /> : undefined,
      actions: issue.otherIds.length ? [{ label: verbs.others(issue.otherIds.length), onClick: () => void list.updateStatus(issue.status, issue.otherIds) }] : undefined,
      onClose: () => {
        toastId.current = null;
        // Closed from the keyboard inside the toast: carry on from the toolbar's
        // bulk menu (or Select once selection mode has ended), not from <body>.
        const fromToast = document.activeElement instanceof HTMLElement && document.activeElement.closest("[data-cms-toast]");
        list.dismissBulkIssue();
        if (fromToast) {
          window.setTimeout(() => {
            const target = document.querySelector<HTMLElement>('[data-toolbar-action="update-items"]') ?? document.querySelector<HTMLElement>('[data-toolbar-action="select"]');
            target?.focus();
          }, 0);
        }
      }
    };
    window.setTimeout(() => {
      // A newer issue (or none) replaced this one before the task ran.
      if (latest.current !== issue) return;
      if (toastId.current) toast.update(toastId.current, options);
      else toastId.current = toast.push(options);
    }, 0);
  }, [guard, issue, list, session, toast]);

  return null;
}

/** The records a bulk change refused, each opening the item to fix it. */
function RefusedRecords({ onOpen, records }: { onOpen: (recordId: string) => void; records: BulkIssue["records"] }) {
  return (
    <ul className="m-0 grid max-h-40 list-disc gap-1 overflow-y-auto pl-4 text-cms-muted">
      {records.map((record) => (
        <li key={record.id}>
          <button
            className={cn("rounded-cms-sm text-left font-medium text-cms-text underline decoration-cms-muted underline-offset-2 hover:decoration-cms-text", focusRing)}
            onClick={() => onOpen(record.id)}
            type="button"
          >
            “{record.title}”
          </button>
          {record.message ? ` — ${record.message}` : ""}
        </li>
      ))}
    </ul>
  );
}

const selectGroups = (view: CollectionsView) => view.groups;
const selectActiveId = (view: CollectionsView) => view.activeId;
const selectCollectionsLoading = (view: CollectionsView) => view.isLoading;

function MobileCollectionPicker() {
  const { guard } = useNavigationGuard();
  const { collections } = useWorkspaceActions();
  const groups = useCollections(selectGroups);
  const activeId = useCollections(selectActiveId);
  return (
    <nav aria-label="CMS collections" className="lg:hidden">
      <Field.Root className="flex shrink-0 items-center gap-3 border-b border-cms-line px-3 py-2">
        <Field.Label className="text-ui text-cms-muted">Collection</Field.Label>
        <Select
          className="min-w-0 flex-1"
          onValueChange={(collectionId) => {
            if (collectionId !== activeId) guard(() => collections.select(collectionId));
          }}
          options={groups.flatMap((group) => group.collections.map((collection) => ({ label: collection.label, value: collection.id })))}
          value={activeId}
        />
      </Field.Root>
    </nav>
  );
}

function Sidebar() {
  const { guard } = useNavigationGuard();
  const { collections } = useWorkspaceActions();
  const groups = useCollections(selectGroups);
  const activeId = useCollections(selectActiveId);
  const isLoading = useCollections(selectCollectionsLoading);
  return (
    <CollectionSidebar
      activeCollectionId={activeId}
      groups={groups}
      isLoading={isLoading}
      onSelectCollection={(collectionId) => {
        if (collectionId !== activeId) guard(() => collections.select(collectionId));
      }}
    />
  );
}

const selectFiltered = (view: RecordListView) => view.filteredRecords;

/** The narrow title list beside an open record. */
function ListPane({ collection }: { collection: CmsCollectionSummary }) {
  const { guard } = useNavigationGuard();
  const { session } = useWorkspaceActions();
  const records = useRecordList(selectFiltered);
  const selectedRecordId = useRecordSession(selectSelectedId);
  if (!selectedRecordId) return null;
  return (
    <RecordListPane
      collection={collection}
      onCreate={() => guard(() => void session.create())}
      onSelectRecord={(recordId) => {
        if (recordId !== selectedRecordId) guard(() => session.select(recordId));
      }}
      records={records}
      selectedRecordId={selectedRecordId}
    />
  );
}

const selectListView = (view: RecordListView) => view;

/** The full table: toolbar, filters, rows, count, and the bulk confirmations. */
function RecordsView({ collection }: { collection: CmsCollectionSummary }) {
  const { guard } = useNavigationGuard();
  const { list, session } = useWorkspaceActions();
  const { bulkIssue, filteredRecords, isLoading, records, search, selectedIds, selectedRecords, selectionMode, sort, status } = useRecordList(selectListView);
  const [pendingUnpublish, setPendingUnpublish] = useState<{ ids: string[]; selected: number; impact: string | null } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ ids: string[]; live: number; impact: string | null } | null>(null);
  const { data } = useCmsBackend();
  // Deleting a record others point at (an author) is announced with the count: load who points where.
  useEffect(() => {
    if (isReferencedCollection(collection.id)) void loadReferenceUses(data, collection.id);
  }, [collection.id, data]);
  const publishable = hasPublishWorkflow(collection);
  const deleteCount = pendingDelete?.ids.length ?? 0;

  // Back from a record (or after deleting one): RecordTable focuses its row, or its neighbour's,
  // so keyboard users keep their place.
  const [focusRecordId, setFocusRecordId] = useState(() => session.peekReturnFocus() ?? undefined);
  useEffect(() => {
    if (!focusRecordId) return;
    session.consumeReturnFocus();
    if (isLoading || filteredRecords.length === 0) return;
    // The table (a child, so its effect ran first) has focused the row; clearing the
    // prop afterwards re-arms it for the next return.
    const frame = requestAnimationFrame(() => setFocusRecordId(undefined));
    return () => cancelAnimationFrame(frame);
  }, [filteredRecords, focusRecordId, isLoading, session]);

  // Mode switches replace the control that was used: put focus where the task continues.
  const toolbarRef = useRef<HTMLElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<"rows" | "select" | "update-items" | null>(null);
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const frame = requestAnimationFrame(() => {
      const toolbar = toolbarRef.current;
      const target =
        pending === "rows"
          ? viewRef.current?.querySelector<HTMLElement>('[role="grid"] [role="row"][tabindex="0"]')
          : pending === "select"
            ? toolbar?.querySelector<HTMLElement>('[data-toolbar-action="select"]')
            : (toolbar?.querySelector<HTMLElement>('button[aria-haspopup="menu"]') ?? toolbar?.querySelector<HTMLElement>('[data-toolbar-action="cancel-selection"]'));
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [selectionMode, bulkIssue]);

  return (
    <div className="flex min-h-0 flex-1 flex-col transition-opacity duration-150 ease-out starting:opacity-0" ref={viewRef}>
      <RecordsToolbar.Root ref={toolbarRef} title={collection.label}>
        {selectionMode ? (
          <>
            <RecordsToolbar.SelectionTitle count={selectedRecords.length} />
            <RecordsToolbar.SearchChip onClear={() => list.setSearch("")} query={search} />
            <RecordsToolbar.Actions>
              {selectedRecords.length > 0 ? (
                <>
                  <RecordsToolbar.ExportSelected onClick={() => list.exportRecords(selectedRecords)} />
                  <RecordsToolbar.DeleteSelected
                    onClick={() => {
                      const uses = selectedRecords.flatMap((record) => recordReferenceUses(data, collection.id, record) ?? []);
                      // A record using two of the selected items is one record that loses references.
                      const distinct = uses.filter((use, index) => uses.findIndex((other) => other.collectionId === use.collectionId && other.id === use.id) === index);
                      setPendingDelete({
                        ids: selectedRecords.map((record) => record.id),
                        live: selectedRecords.filter((record) => Boolean(record.liveValues)).length,
                        impact: describeDeleteImpact(collection.id, distinct)
                      });
                    }}
                  />
                  {publishable ? (
                    <RecordsToolbar.UpdateItems
                      options={[
                        { disabled: !selectedRecords.some((record) => record.publishStatus !== "queued_to_publish"), label: "Queue to publish", onSelect: () => void list.updateStatus("queued_to_publish") },
                        { label: "Move to draft", onSelect: () => void list.updateStatus("draft") },
                        {
                          disabled: !selectedRecords.some((record) => Boolean(record.liveValues)),
                          label: "Unpublish",
                          // Only live items change; the dialog says how many.
                          onSelect: () => {
                            const liveRecords = selectedRecords.filter((record) => Boolean(record.liveValues));
                            const uses = liveRecords.flatMap((record) => recordReferenceUses(data, collection.id, record) ?? []);
                            const distinct = uses.filter((use, index) => uses.findIndex((other) => other.collectionId === use.collectionId && other.id === use.id) === index);
                            setPendingUnpublish({
                              ids: liveRecords.map((record) => record.id),
                              selected: selectedRecords.length,
                              impact: describeDeleteImpact(collection.id, distinct)
                            });
                          }
                        }
                      ]}
                    />
                  ) : null}
                  <RecordsToolbar.Separator />
                </>
              ) : null}
              <RecordsToolbar.CancelSelection
                onClick={() => {
                  pendingFocus.current = "select";
                  list.toggleSelectionMode();
                }}
              />
            </RecordsToolbar.Actions>
          </>
        ) : (
          <>
            <RecordsToolbar.Title />
            <RecordsToolbar.Actions>
              <RecordsToolbar.Search onChange={list.setSearch} value={search} />
              <RecordViewOptions onSortChange={list.setSort} onStatusChange={list.setStatus} publishable={publishable} sort={sort} status={status} />
              <RecordsToolbar.StartSelection
                onClick={() => {
                  pendingFocus.current = "rows";
                  list.toggleSelectionMode();
                }}
              />
              <RecordsToolbar.ExportView onClick={() => list.exportRecords(filteredRecords)} />
              {canCreate(collection) ? (
                <>
                  <RecordsToolbar.Import onClick={() => list.setImportOpen(true)} />
                  <RecordsToolbar.Create label={singularize(collection.label)} onClick={() => guard(() => void session.create())} />
                </>
              ) : null}
            </RecordsToolbar.Actions>
          </>
        )}
      </RecordsToolbar.Root>
      {/* The footer shows the count; this keeps search and filter results announced without repeating it on screen. */}
      <RecordResultCount className="sr-only" count={filteredRecords.length} total={records.length} />
      <RecordTable
        collection={collection}
        focusRecordId={focusRecordId}
        hasSearch={search.trim().length > 0 || status !== "all"}
        isLoading={isLoading}
        onResetView={list.resetView}
        onSelectRecord={(recordId) => guard(() => session.select(recordId))}
        onToggleSelectAll={list.toggleSelectAll}
        onToggleSelected={list.toggleSelected}
        records={filteredRecords}
        selectedIds={selectedIds}
        selectionMode={selectionMode}
      />
      <footer className="flex h-7 shrink-0 items-center border-t border-cms-line px-3 text-ui tabular-nums text-cms-subtle">
        {filteredRecords.length === records.length ? `${records.length} records` : `${filteredRecords.length} of ${records.length} records`}
      </footer>

      <ConfirmDialog
        confirmLabel="Unpublish"
        description={unpublishDescription(pendingUnpublish)}
        onConfirm={() => {
          if (pendingUnpublish?.ids.length) void list.updateStatus("not_published", pendingUnpublish.ids);
        }}
        onOpenChange={(open) => {
          if (!open) setPendingUnpublish(null);
        }}
        open={pendingUnpublish !== null}
        title={`Unpublish ${pendingUnpublish?.ids.length ?? 0} live item${pendingUnpublish?.ids.length === 1 ? "" : "s"}?`}
      />
      <ConfirmDialog
        confirmLabel="Delete"
        description={deleteDescription(pendingDelete)}
        onConfirm={() => {
          if (pendingDelete) {
            pendingFocus.current = "select";
            list.toggleSelectionMode();
            void list.deleteRecords(pendingDelete.ids);
          }
        }}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        open={pendingDelete !== null}
        title={`Delete ${deleteCount} ${deleteCount === 1 ? singularize(collection.label).toLowerCase() : collection.label.toLowerCase()}?`}
      />
    </div>
  );
}

const selectImportOpen = (view: RecordListView) => view.isImportOpen;

/** The collection's table, or the import screen in its place while an import is open. */
function CollectionView({ collection }: { collection: CmsCollectionSummary }) {
  const { list } = useWorkspaceActions();
  const importing = useRecordList(selectImportOpen);
  if (!importing) return <RecordsView collection={collection} />;
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <ImportScreen collection={collection} key={collection.id} onClose={() => list.setImportOpen(false)} onImport={list.importRecords} />
    </Suspense>
  );
}

function unpublishDescription(pending: { ids: string[]; selected: number; impact: string | null } | null) {
  if (!pending) return "";
  const live = pending.ids.length;
  const scope = live < pending.selected ? `Only the ${live} live item${live === 1 ? "" : "s"} of the ${pending.selected} selected change; the others are left as they are. ` : "";
  const impact = pending.impact ? `${pending.impact} ` : "";
  return `${scope}${impact}Unpublished items leave the site at the next rebuild and keep their current values as drafts.`;
}

function deleteDescription(pending: { ids: string[]; live: number; impact: string | null } | null) {
  if (!pending) return "";
  const { ids, live, impact } = pending;
  const prefix = impact ? `${impact} ` : "";
  if (live === 0) return `${prefix}This cannot be undone.`;
  const who = ids.length === 1 ? "This item is" : live === ids.length ? `All ${ids.length} are` : `${live} of the ${ids.length} selected are`;
  return `${prefix}${who} live on the site. Deleting removes ${ids.length === 1 ? "it" : "them"} from the site at the next rebuild. To keep ${ids.length === 1 ? "the item" : "items"} but take ${ids.length === 1 ? "it" : "them"} off the site, Unpublish instead. This cannot be undone.`;
}

const bulkVerbs: Record<BulkIssue["status"], { cant: string; others: (count: number) => string }> = {
  queued_to_publish: { cant: "Can't queue", others: (count) => `Queue the ${count} other${count === 1 ? "" : "s"}` },
  draft: { cant: "Can't move to draft", others: (count) => `Move the ${count} other${count === 1 ? "" : "s"} to draft` },
  not_published: { cant: "Can't unpublish", others: (count) => `Unpublish the ${count} other${count === 1 ? "" : "s"}` }
};

