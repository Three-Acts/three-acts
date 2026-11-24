/* eslint-disable react-refresh/only-export-components */
import { createContext, lazy, memo, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentPropsWithRef, type ReactNode, type RefObject } from "react";
import { AlertCircle, ArrowLeft, Check, Copy, EllipsisVertical, Eye, Lock, MoreHorizontal, PenLine, RotateCcw, Trash2, X } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Tabs } from "@base-ui/react/tabs";
import { cn } from "@three-acts/utils";
import type { CmsField, CmsRecordValue, ImageGalleryField, PublishStatus } from "../../cms/types";
import { formatDateTime } from "../../lib/format";
import { canCreate, getRecordTitle, hasPublishWorkflow, isEditable } from "../../lib/records";
import { BareIconButton, Button, buttonVariants, ConfirmDialog, focusRing, PanelHeader, popupClass, showsLiveMarker, SplitButton, StatusPill, statusShortLabels, statusSummary, Tooltip } from "../atoms";
import { WorkspaceContext } from "../../workspace/controller";
import type { RecordSessionView } from "../../workspace/controller";
import { useNavigationGuard, useOptionalNavigationGuard } from "../../workspace/navigation";
import type { UploadableField } from "../../workspace/record-session";
import { useStoreSelector, type Store } from "../../workspace/store";
import { useRecordSession, useWorkspaceActions } from "../../workspace/hooks";
import { EditorSection } from "./editor-section";
import { DetailRow } from "./detail-row";
import { FieldControl } from "./field-control";
import { groupEditorFields } from "./field-groups";
import { describeSaveIssue, describeStatusIssue, planPublishActions, saveStateOf, type PublishActionKind } from "./save-state";
import { isSlugLinked } from "../../workspace/slug";
import { describeDeleteImpact, referencedValueFields } from "../../lib/reference-uses";
import { RecordRelations } from "./record-relations";

/** Whether other records point at the saved value of `key` (unknown counts as yes once a value is saved). */
function slugInUse(view: RecordSessionView, key: string): boolean {
  if (!view.collection || !referencedValueFields(view.collection.id).includes(key)) return false;
  if (view.referenceUses === null) return String(view.lastSaved?.values[key] ?? "") !== "";
  return view.referenceUses.length > 0;
}
import * as Layout from "./record-editor-layout";

/**
 * The record editor as composable parts. Every part reads the open record
 * from an editor session source — `{ state, actions }` behind a context —
 * instead of taking the record, callbacks and flags as props. Inside the
 * workspace the source is the workspace record session; anything with its
 * own record state supplies one through `<RecordEditor.Provider>`.
 *
 *   <RecordEditor.Root>
 *     <RecordEditor.Header>
 *       <RecordEditor.Heading>
 *         <RecordEditor.Back />
 *         <RecordEditor.Title><RecordEditor.SaveState /></RecordEditor.Title>
 *       </RecordEditor.Heading>
 *       <RecordEditor.Actions>
 *         <RecordEditor.Status /><RecordEditor.PublishActions /><RecordEditor.SaveButton />
 *       </RecordEditor.Actions>
 *     </RecordEditor.Header>
 *     <RecordEditor.Alerts />
 *     <RecordEditor.Content />
 *     <RecordEditor.Footer><RecordEditor.Duplicate /><RecordEditor.Discard /><RecordEditor.Delete /></RecordEditor.Footer>
 *   </RecordEditor.Root>
 */

// Loaded with the Preview tab: the content renderer stays out of the editor's first paint.
const RecordPreview = lazy(() => import("./record-preview").then((module) => ({ default: module.RecordPreview })));

const READ_ONLY_HINT = "Records in this collection are created by the site and cannot be edited.";

/** What the parts can ask of the session that owns the record. Optional actions hide their controls. */
export type EditorActions = {
  back: () => void;
  updateValue: (fieldKey: string, value: CmsRecordValue) => void;
  uploadAsset: (field: UploadableField, file: File) => void;
  uploadGallery: (field: ImageGalleryField, files: File[]) => void;
  uploadGalleryItem: (field: ImageGalleryField, index: number, file: File) => void;
  save: () => void;
  saveAsNew?: () => void;
  flush?: () => void;
  retry?: () => void;
  changeStatus: (status: Exclude<PublishStatus, "published">) => void | Promise<unknown>;
  revertToLive?: () => void;
  reload?: () => void;
  discard?: () => void;
  duplicate: () => void;
  delete: () => void;
  dismissStatusIssue?: () => void;
  /** Opens a record that points at this one (e.g. an article using this author's slug). */
  openReference?: (use: { collectionId: string; id: string }) => void;
  /** Where to put focus when the editor mounts (New/Duplicate → Title, open → heading). */
  peekFocusIntent?: () => "title" | "heading" | null;
  consumeFocusIntent?: () => void;
};

/** A session implementation: a subscribable state plus actions. */
export type EditorSource = {
  store: Store<unknown>;
  view: (state: unknown) => RecordSessionView;
  actions: EditorActions;
};

const EditorSourceContext = createContext<EditorSource | null>(null);

/** Supplies a non-workspace session (e.g. a settings screen's own record state) to the parts below. */
export function Provider({ children, source }: { children: ReactNode; source: EditorSource }) {
  return <EditorSourceContext.Provider value={source}>{children}</EditorSourceContext.Provider>;
}

/** The workspace record session as an editor source (the default inside the workspace). */
function useWorkspaceSource(): EditorSource | null {
  const controller = useContext(WorkspaceContext);
  const navigation = useOptionalNavigationGuard();
  return useMemo(() => {
    if (!controller) return null;
    const { actions, store, views } = controller;
    const session = actions.session;
    const guard = navigation?.guard ?? ((action: () => void) => action());
    const source: EditorSource = {
      store: store as Store<unknown>,
      view: (state) => views.session(state as Parameters<typeof views.session>[0]),
      actions: {
        back: () => guard(() => session.select(null)),
        updateValue: session.updateValue,
        uploadAsset: (field, file) => void session.uploadAsset(field, file),
        uploadGallery: (field, files) => void session.uploadGallery(field, files),
        uploadGalleryItem: (field, index, file) => void session.uploadGalleryItem(field, index, file),
        save: () => void session.save(),
        saveAsNew: () => void session.saveAsNew(),
        flush: () => void session.flush(),
        retry: () => void session.retry(),
        changeStatus: (status) => session.changeStatus(status),
        revertToLive: () => void session.revertToLive(),
        reload: () => void session.reload(),
        discard: session.discard,
        dismissStatusIssue: session.dismissStatusIssue,
        peekFocusIntent: session.peekFocusIntent,
        consumeFocusIntent: session.consumeFocusIntent,
        // Leaving the record: a dirty explicit-save record asks Discard / Cancel, like Back.
        duplicate: () => guard(() => void session.duplicate()),
        openReference: (use) =>
          guard(() => {
            actions.collections.select(use.collectionId);
            session.select(use.id);
          }),
        delete: () => {
          const id = views.session(store.get()).record?.id;
          if (id) void actions.list.deleteRecords([id]);
        }
      }
    };
    return source;
  }, [controller, navigation?.guard]);
}

function useEditorSource(): EditorSource {
  const explicit = useContext(EditorSourceContext);
  const workspace = useWorkspaceSource();
  const source = explicit ?? workspace;
  if (!source) throw new Error("RecordEditor parts need a <WorkspaceProvider> or a <RecordEditor.Provider>.");
  return source;
}

/** Selector hook over the editor session; re-renders only when the selected value changes. */
function useEditor<T>(selector: (view: RecordSessionView) => T, isEqual?: (a: T, b: T) => boolean): T {
  const source = useEditorSource();
  const select = useCallback((state: unknown) => selector(source.view(state)), [selector, source]);
  return useStoreSelector(source.store, select, isEqual);
}

type ConfirmKind = "delete" | "discard" | "reload" | "unpublish" | "revert";

/**
 * Small or short viewports (below lg, or under 700px tall — e.g. a phone, or
 * 200% zoom): the editor keeps one pinned line (the header) and moves
 * Duplicate/Delete into a header menu, so most of the height is for writing.
 */
const COMPACT_QUERY = "(max-width: 1023px), (max-height: 699px)";
function subscribeCompact(onChange: () => void) {
  const query = window.matchMedia(COMPACT_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
export function useCompactEditor(): boolean {
  return useSyncExternalStore(subscribeCompact, () => window.matchMedia(COMPACT_QUERY).matches, () => false);
}

/** Editor-local UI state shared by the parts of one open record. */
type EditorUi = {
  confirm: (kind: ConfirmKind) => void;
  /** Write / Preview tab, lifted here so "Show field" can return to Write. */
  view: string;
  setView: (view: string) => void;
  /** Scrolls to and focuses the control of the field showing an inline error. */
  showErrorField: () => void;
  /** After an action replaced or removed the focused control: focus the publish control, else the heading. */
  restoreFocus: () => void;
  /** One-based index of the last field reached by Show field. */
  issueProgress: { current: number; total: number } | null;
  compact: boolean;
};
const EditorUiContext = createContext<EditorUi | null>(null);

function useEditorUi(): EditorUi {
  const value = useContext(EditorUiContext);
  if (!value) throw new Error("RecordEditor parts must be rendered inside <RecordEditor.Root>.");
  return value;
}

// Narrow selectors: each part re-renders only for what it shows.
const selectRecord = (view: RecordSessionView) => view.record;
const selectCollection = (view: RecordSessionView) => view.collection;
const selectCollectionId = (view: RecordSessionView) => view.collection?.id ?? null;
const selectReferenceUses = (view: RecordSessionView) => view.referenceUses;
const selectRecordId = (view: RecordSessionView) => view.record?.id ?? null;
const selectHasRecord = (view: RecordSessionView) => view.record !== null;
const selectTitle = (view: RecordSessionView) => (view.collection && view.record ? getRecordTitle(view.collection, view.record) : "");
// Autosave sessions serialise every save, so only uploads block actions there;
// explicit-save sessions also wait for the save in flight.
const selectBusy = (view: RecordSessionView) => view.uploadingField !== null || (!view.autosaves && view.isSaving);
const selectDiffersFromLive = (view: RecordSessionView) => view.differsFromLive;
const selectIsSaving = (view: RecordSessionView) => view.isSaving;
const selectPublishStatus = (view: RecordSessionView) => view.record?.publishStatus ?? null;
const selectHasLive = (view: RecordSessionView) => Boolean(view.record?.liveValues);
const selectIsDirty = (view: RecordSessionView) => view.isDirty;
const selectHasConflict = (view: RecordSessionView) => view.hasConflict;
const selectSaveIssue = (view: RecordSessionView) => view.saveIssue;
const selectAutosaves = (view: RecordSessionView) => view.autosaves;
const selectEditable = (view: RecordSessionView) => (view.collection ? isEditable(view.collection) : false);
const selectPublishable = (view: RecordSessionView) => (view.collection ? hasPublishWorkflow(view.collection) : false);
const selectHasPreview = (view: RecordSessionView) => Boolean(view.collection?.preview);
const selectCreatedAt = (view: RecordSessionView) => view.record?.createdAt ?? "";
const selectModifiedAt = (view: RecordSessionView) => view.record?.modifiedAt ?? "";
// Blind to `statusIssue` on purpose: a refused status change is not a save failure.
const selectSaveState = (view: RecordSessionView) => saveStateOf(view);
const selectStatusIssue = (view: RecordSessionView) => view.statusIssue;
const selectSaveIssueKind = (view: RecordSessionView) => view.saveIssueKind;
const selectFieldErrorCount = (view: RecordSessionView) => view.fieldErrors.length;
const selectFieldErrors = (view: RecordSessionView) => view.fieldErrors;
const sameSaveState = (a: ReturnType<typeof selectSaveState>, b: ReturnType<typeof selectSaveState>) => a.kind === b.kind && a.label === b.label;

/**
 * Frame of the open record. Keyed by record id so confirmations and the
 * Write/Preview tab reset when another record opens. Owns the ⌘S / Ctrl+S
 * save-now shortcut and the editor's confirmation dialog.
 */
export function Root(props: ComponentPropsWithRef<"section">) {
  const recordId = useEditor(selectRecordId);
  if (!recordId) return null;
  return <RootContent key={recordId} {...props} />;
}

/**
 * The editor-local UI shared by every part of one record: confirmations
 * (whose text outlives `open`, so it never flips during the exit
 * transition), the Write/Preview tab, Show field and focus restoration.
 * Used by `Root` (the full editor) and `Scope` (parts hosted elsewhere).
 */
/** Where Show field puts focus inside a field, in order of preference. */
const FIELD_FOCUS_ORDER = [
  '[contenteditable="true"]',
  'input:not([type="hidden"]):not([tabindex="-1"]):not([aria-hidden="true"]), textarea, select',
  'button:not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'
];

function useEditorUiController(rootRef: RefObject<HTMLElement | null>, compact: boolean) {
  const source = useEditorSource();
  const title = useEditor(selectTitle);
  const hasLive = useEditor(selectHasLive);
  const collectionId = useEditor(selectCollectionId);
  const referenceUses = useEditor(selectReferenceUses);
  const [confirmation, setConfirmation] = useState<{ kind: ConfirmKind; open: boolean }>({ kind: "delete", open: false });
  const [view, setView] = useState("write");
  const [issueProgress, setIssueProgress] = useState<{
    current: number;
    total: number;
    sourceIssue: unknown;
    sourceFieldErrors: unknown;
  } | null>(null);
  const { actions } = source;
  // Records pointing at this one lose their reference: say so first.
  const impact = collectionId && referenceUses ? describeDeleteImpact(collectionId, referenceUses) : null;
  const deleteDescription = [
    impact,
    hasLive
      ? `“${title}” is live on the site. Deleting it removes it from the site at the next rebuild. To keep the item but take it off the site, Unpublish instead. This cannot be undone.`
      : "This record will be deleted. This cannot be undone."
  ]
    .filter(Boolean)
    .join(" ");
  const unpublishImpact = collectionId && referenceUses ? describeDeleteImpact(collectionId, referenceUses) : null;
  const details: Record<ConfirmKind, { title: string; description: string; label: string; action?: () => void }> = {
    delete: { title: `Delete ${title}?`, description: deleteDescription, label: "Delete", action: actions.delete },
    discard: { title: "Discard unsaved changes?", description: "Your unsaved changes will be replaced with the last saved version.", label: "Discard changes", action: actions.discard },
    reload: {
      title: "Reload the latest version?",
      description: "Your unsaved changes will be replaced with the latest saved version. Copy any text you want to keep before continuing.",
      label: "Reload latest",
      action: actions.reload
    },
    unpublish: {
      title: `Unpublish ${title}?`,
      description: [
        unpublishImpact,
        "This removes the live snapshot, so the next site rebuild takes this item off the website. Its current values are kept as an unpublished draft. To undo edits but stay live, use Revert to live version instead."
      ].filter(Boolean).join(" "),
      label: "Unpublish",
      action: () => actions.changeStatus("not_published")
    },
    revert: {
      title: "Revert to the live version?",
      description: "Every field returns to what the live site shows now and the draft changes are discarded. This cannot be undone.",
      label: "Revert to live",
      action: actions.revertToLive
    }
  };
  const active = details[confirmation.kind];
  // Show field cycles from the field it showed last; a new refusal starts again from the top.
  const lastShownField = useRef<HTMLElement | null>(null);
  const statusIssue = useEditor(selectStatusIssue);
  const fieldErrors = useEditor(selectFieldErrors);
  useEffect(() => {
    lastShownField.current = null;
  }, [statusIssue, fieldErrors]);
  const currentIssueProgress = issueProgress?.sourceIssue === statusIssue && issueProgress.sourceFieldErrors === fieldErrors ? issueProgress : null;
  const ui = useMemo<EditorUi>(
    () => ({
      confirm: (kind: ConfirmKind) => setConfirmation({ kind, open: true }),
      view,
      setView,
      showErrorField: () => {
        setView("write");
        // After the Write panel is shown: the inline error marks the field (FormField `data-field-error`).
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const scope = rootRef.current?.closest("section") ?? rootRef.current;
            const fields = [...(scope?.querySelectorAll("[data-field-error]") ?? [])].flatMap((error) => (error.parentElement ? [error.parentElement] : []));
            // Repeated presses walk through the named fields, wrapping round.
            const last = lastShownField.current;
            const fieldRoot = (last?.isConnected ? fields.find((field) => Boolean(last.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING)) : undefined) ?? fields[0];
            if (!fieldRoot) return;
            lastShownField.current = fieldRoot;
            setIssueProgress({ current: fields.indexOf(fieldRoot) + 1, total: fields.length, sourceIssue: statusIssue, sourceFieldErrors: fieldErrors });
            // The place to type first (a rich-text body, not its toolbar), then a field, then any control (a picker).
            const control = FIELD_FOCUS_ORDER.map((selector) => fieldRoot.querySelector<HTMLElement>(selector)).find(Boolean);
            fieldRoot.scrollIntoView({ block: "center" });
            control?.focus({ preventScroll: true });
          })
        );
      },
      restoreFocus: () => {
        requestAnimationFrame(() => {
          const root = rootRef.current;
          if (!root || !root.isConnected) return;
          // Only when focus was dropped (the used control was replaced or removed):
          // never pull it back from where an action deliberately sent it (e.g. a field to fix).
          const focused = document.activeElement;
          if (focused && focused !== document.body) return;
          const target =
            root.querySelector<HTMLElement>("[data-publish-actions] button:not([disabled])") ??
            root.querySelector<HTMLElement>("[data-record-heading]") ??
            root.querySelector<HTMLElement>("button:not([disabled])");
          target?.focus();
        });
      },
      issueProgress: currentIssueProgress,
      compact
    }),
    [compact, currentIssueProgress, fieldErrors, rootRef, statusIssue, view]
  );
  const dialog = (
    <ConfirmDialog
      confirmLabel={active.label}
      description={active.description}
      onConfirm={() => active.action?.()}
      onOpenChange={(open) => {
        if (open) return;
        setConfirmation((current) => ({ ...current, open: false }));
        // The dialog's trigger may be gone (Revert, Unpublish): once it has
        // closed, put focus back in the editor instead of on <body>.
        if (confirmation.kind !== "delete") window.setTimeout(ui.restoreFocus, 220);
      }}
      open={confirmation.open}
      title={active.title}
    />
  );
  return { ui, dialog };
}

function RootContent({ children, className, onBlur, ref: consumerRef, ...props }: ComponentPropsWithRef<"section">) {
  const source = useEditorSource();
  const title = useEditor(selectTitle);
  const editable = useEditor(selectEditable);
  const compact = useCompactEditor();
  const rootRef = useRef<HTMLElement | null>(null);
  const { ui, dialog } = useEditorUiController(rootRef, compact);

  useEffect(() => {
    if (!editable) return;
    function saveFromKeyboard(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        const view = source.view(source.store.get());
        // Autosave sessions queue the save-now behind any save in flight.
        if (view.hasConflict) return;
        if (view.autosaves || (view.uploadingField === null && !view.isSaving)) source.actions.save();
      }
    }
    window.addEventListener("keydown", saveFromKeyboard);
    return () => window.removeEventListener("keydown", saveFromKeyboard);
  }, [editable, source]);

  // Focus where the task continues: Title for a new record, the heading for an opened one.
  useEffect(() => {
    const intent = source.actions.peekFocusIntent?.() ?? null;
    if (!intent) return;
    const frame = requestAnimationFrame(() => {
      const root = rootRef.current;
      if (!root) return;
      source.actions.consumeFocusIntent?.();
      if (intent === "title") {
        const view = source.view(source.store.get());
        const titleLabel = view.collection?.fields.find((field) => field.key === view.collection?.titleField)?.label;
        const label = [...root.querySelectorAll("label")].find((item) => item.textContent?.replace("*", "").trim() === titleLabel);
        const control = (label?.htmlFor ? document.getElementById(label.htmlFor) : null) ?? label?.parentElement?.querySelector<HTMLElement>('input, textarea, [contenteditable="true"]');
        if (control) {
          control.focus();
          return;
        }
      }
      root.querySelector<HTMLElement>("[data-record-heading]")?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [source]);

  const { actions } = source;
  return (
    <EditorUiContext.Provider value={ui}>
      <Layout.Root
        aria-label={`${title} editor`}
        ref={consumerRef ? [rootRef, consumerRef] : rootRef}
        className={cn("transition-[opacity,translate] duration-200 ease-out starting:translate-x-1 starting:opacity-0", className)}
        {...props}
        // Leaving a field saves it right away (autosave sessions); a consumer's onBlur still runs.
        onBlur={(event) => {
          onBlur?.(event);
          actions.flush?.();
        }}
      >
        {children}
      </Layout.Root>
      {dialog}
    </EditorUiContext.Provider>
  );
}

/**
 * Hosts editor parts outside the editor frame (e.g. a settings screen's
 * header): confirmations and focus restoration, without the editor layout.
 * With `saveShortcut`, ⌘S / Ctrl+S saves from anywhere on the page while it
 * is mounted (unless a closer handler already took the keystroke).
 */
export function Scope({ children, compact = false, saveShortcut = false }: { children: ReactNode; compact?: boolean; saveShortcut?: boolean }) {
  const source = useEditorSource();
  const rootRef = useRef<HTMLElement | null>(null);
  const { ui, dialog } = useEditorUiController(rootRef, compact);

  useEffect(() => {
    if (!saveShortcut) return;
    function saveFromKeyboard(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      // The screen's own handler (focus inside its panel) already took it.
      if (event.defaultPrevented) return;
      event.preventDefault();
      const view = source.view(source.store.get());
      // The source decides what a save during a save in flight means (run after it, or blocked with a reason).
      if (view.isDirty && !view.hasConflict) source.actions.save();
    }
    window.addEventListener("keydown", saveFromKeyboard);
    return () => window.removeEventListener("keydown", saveFromKeyboard);
  }, [saveShortcut, source]);

  return (
    <EditorUiContext.Provider value={ui}>
      <span className="contents" ref={rootRef}>
        {children}
      </span>
      {dialog}
    </EditorUiContext.Provider>
  );
}

/**
 * The record header. On wide viewports it is one 40px row (`h-header`):
 * back and title on the left; save state, status and actions on the right.
 * On compact viewports it is pinned and has two rows: back, save state,
 * status and actions; then the title on a row of its own (up to two lines),
 * so neither squeezes the other.
 */
export function Header({ className, ...props }: ComponentPropsWithRef<"header">) {
  const { compact } = useEditorUi();
  return (
    <Layout.Header
      className={cn(compact ? "sticky top-0 z-20 flex-wrap gap-x-2 gap-y-1 bg-cms-bg py-2" : "h-header flex-nowrap py-0", className)}
      data-compact={compact ? "" : undefined}
      {...props}
    />
  );
}

/** Duplicate/Delete row; on compact viewports these live in the header's More actions menu instead. */
export function Footer(props: ComponentPropsWithRef<"footer">) {
  const { compact } = useEditorUi();
  if (compact) return null;
  return <Layout.Footer {...props} />;
}

/** Left cluster of the header: back and title. */
export function Heading({ className, ...props }: ComponentPropsWithRef<"div">) {
  const { compact } = useEditorUi();
  // Compact: its parts join the header's rows directly (see Header).
  return <div className={cn(compact ? "contents" : "flex min-w-0 flex-1 items-center gap-2.5", className)} {...props} />;
}

/** Right cluster of the header: save state, status and actions. */
export function Actions({ className, ...props }: ComponentPropsWithRef<"div">) {
  const { compact } = useEditorUi();
  // Compact: fills the first row beside Back; the save state takes the slack and truncates.
  return <div className={cn("flex items-center gap-2 flex-nowrap", compact ? "min-w-0 flex-1 justify-end" : "shrink-0 gap-3", className)} {...props} />;
}

/**
 * The header overflow menu on compact viewports: Duplicate, Discard (explicit
 * save), Delete — the actions the pinned footer holds on larger screens.
 */
export function MoreActions() {
  const { actions } = useEditorSource();
  const { compact, confirm } = useEditorUi();
  const collection = useEditor(selectCollection);
  const editable = useEditor(selectEditable);
  const autosaves = useEditor(selectAutosaves);
  const isDirty = useEditor(selectIsDirty);
  const busy = useEditor(selectBusy);
  if (!compact || !collection) return null;
  const items = [
    ...(editable && canCreate(collection) ? [{ label: "Duplicate", onSelect: () => actions.duplicate() }] : []),
    ...(editable && !autosaves && isDirty && actions.discard ? [{ label: "Discard changes", onSelect: () => confirm("discard") }] : []),
    { label: "Delete", onSelect: () => confirm("delete") }
  ];
  return (
    <Menu.Root>
      {/* Vertical dots: record actions, distinct from the horizontal "More publish options". */}
      <Menu.Trigger aria-label="More actions" className={cn(buttonVariants({ variant: "normal" }), "px-1.5")} disabled={busy}>
        <EllipsisVertical aria-hidden="true" size={15} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" className="z-60 outline-none" sideOffset={4}>
          <Menu.Popup className={cn(popupClass, "min-w-40 p-1 text-ui")}>
            {items.map((item) => (
              <Menu.Item className="flex cursor-default items-center rounded-cms-sm px-2 py-1.5 outline-none data-highlighted:bg-cms-raised" key={item.label} onClick={item.onSelect}>
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function Back() {
  const { actions } = useEditorSource();
  return (
    <Tooltip content="Back to table">
      <BareIconButton aria-label="Back to table" onClick={actions.back}>
        <ArrowLeft size={16} />
      </BareIconButton>
    </Tooltip>
  );
}

/** The record title (h2). Focusable by script (tabIndex −1) so opening a record lands there. */
export function Title({ children, className, ...props }: ComponentPropsWithRef<"div">) {
  const title = useEditor(selectTitle);
  const collection = useEditor(selectCollection);
  const { compact } = useEditorUi();
  return (
    <div className={cn(compact ? "contents" : "min-w-0", className)} {...props}>
      {compact && collection ? <h1 className="sr-only">{collection.label}</h1> : null}
      <h2
        className={cn(
          "m-0 min-w-0 text-sm font-semibold text-cms-text outline-none",
          // Compact: its own row under the controls, wrapping to two lines before truncating.
          compact ? "order-last line-clamp-2 basis-full break-words" : "truncate"
        )}
        data-record-heading=""
        tabIndex={-1}
      >
        {title}
      </h2>
      {children}
    </div>
  );
}

/**
 * Save state (and, on compact viewports, a short live-site note) at the start
 * of the header's right cluster.
 */
export function StatusLine({ className, ...props }: ComponentPropsWithRef<"div">) {
  const { compact } = useEditorUi();
  return <div className={cn("flex min-w-0 items-center gap-x-2 whitespace-nowrap text-ui text-cms-muted", compact ? "flex-1 flex-nowrap overflow-hidden" : "shrink-0", className)} {...props} />;
}

/**
 * Live save state (role=status): Saving… / Saved / Unsaved changes /
 * Couldn't save. A failed autosave offers Retry beside it. The label
 * fades in only when it settles (Saved, Couldn't save) — never on the
 * keystroke-driven Unsaved/Saving flips.
 */
export function SaveState() {
  const { actions } = useEditorSource();
  const editable = useEditor(selectEditable);
  const autosaves = useEditor(selectAutosaves);
  const state = useEditor(selectSaveState, sameSaveState);
  if (!editable) return null;
  const settles = state.kind === "saved" || state.kind === "failed" || state.kind === "invalid" || state.kind === "conflict";
  return (
    <>
      <p aria-live="polite" className="m-0 flex items-center gap-1.5" role="status">
        {state.kind === "saved" ? (
          <Check aria-hidden="true" size={12} className="text-cms-success" />
        ) : (
          <span aria-hidden="true" className={cn("size-1.5 rounded-full", state.kind === "failed" || state.kind === "invalid" || state.kind === "conflict" ? "bg-cms-danger" : "bg-cms-pending")} />
        )}
        <span className={cn(settles && "transition-[opacity,translate] duration-150 ease-out starting:translate-y-0.5 starting:opacity-0")} key={state.kind}>
          {state.label}
        </span>
      </p>
      {autosaves && state.kind === "failed" && actions.retry ? (
        <button className={cn("rounded-cms-sm font-medium text-cms-text underline decoration-cms-muted underline-offset-2 hover:decoration-cms-text", focusRing)} onClick={actions.retry} type="button">
          Retry
        </button>
      ) : null}
    </>
  );
}

const selectLiveState = (view: RecordSessionView) => {
  if (!view.collection || !view.record || !hasPublishWorkflow(view.collection)) return null;
  const hasLive = Boolean(view.record.liveValues);
  const plan = planPublishActions(view.record.publishStatus, hasLive, view.differsFromLive);
  const canRevert = hasLive && view.differsFromLive;
  if (plan.effectiveStatus === "queued_to_publish") return { text: hasLive ? "Queued — the live site updates at the next publish" : "Queued — goes live at the next publish", canRevert };
  if (plan.effectiveStatus === "published") return { text: "Live site is up to date", canRevert: false };
  if (canRevert) return { text: "Draft changes — live site unchanged", canRevert };
  return { text: "Not on the live site", canRevert: false };
};
const sameLiveState = (a: ReturnType<typeof selectLiveState>, b: ReturnType<typeof selectLiveState>) => a?.text === b?.text && a?.canRevert === b?.canRevert;

/**
 * A short note on what the working values mean for the live site, on compact
 * viewports only. Wide headers keep one row: the full note is the status
 * badge's tooltip and Revert to live version is in the publish menu.
 */
export function LiveState() {
  const { compact } = useEditorUi();
  const live = useEditor(selectLiveState, sameLiveState);
  const status = useEditor(selectPublishStatus);
  if (!live || !compact) return null;
  // The pinned compact header keeps this concise so a phone user can see what
  // happens to the live site without opening a menu.
  const shortText = status === "queued_to_publish"
    ? "Queued · next publish"
    : status === "published"
      ? "Live site is current"
      : live.canRevert
        ? "Draft · live unchanged"
        : "Not on live site";
  return <span className="min-w-0 truncate text-cms-muted" title={live.text}>{shortText}</span>;
}

export function Status() {
  const { compact } = useEditorUi();
  const live = useEditor(selectLiveState, sameLiveState);
  const publishable = useEditor(selectPublishable);
  const status = useEditor(selectPublishStatus);
  const hasLive = useEditor(selectHasLive);
  if (!publishable || !status) return null;
  if (compact) {
    // The short label becomes visible once the compact header has room for it.
    const shortLabel = statusShortLabels[status];
    return (
      <span className="inline-flex shrink-0 items-center">
        <StatusPill compact live={hasLive} status={status} />
        <span className="sr-only">{statusSummary(status, hasLive)}</span>
        <span aria-hidden="true" className="hidden min-[600px]:inline text-ui text-cms-muted">{shortLabel}</span>
      </span>
    );
  }
  // Wide headers drop the live-site line. Screen readers get it beside the badge; sighted
  // users get it as the badge's tooltip, unless the live marker already explains (its own tooltip).
  if (!live) return <StatusPill live={hasLive} status={status} />;
  const badge = (
    <span className="inline-flex shrink-0 items-center">
      <StatusPill live={hasLive} status={status} />
      <span className="sr-only">, {live.text}</span>
    </span>
  );
  return showsLiveMarker(status, hasLive) ? badge : <Tooltip content={live.text}>{badge}</Tooltip>;
}

const actionLabels: Record<PublishActionKind, string> = {
  queue: "Queue to publish",
  unqueue: "Move to draft",
  unpublish: "Unpublish"
};

/**
 * Contextual publish actions (see `planPublishActions`): one primary action
 * only when there is something to publish, the rest in a menu, never a no-op.
 * Status changes are serialised behind any in-flight autosave.
 */
export function PublishActions() {
  const { actions } = useEditorSource();
  const { confirm } = useEditorUi();
  const publishable = useEditor(selectPublishable);
  const editable = useEditor(selectEditable);
  const hasConflict = useEditor(selectHasConflict);
  const status = useEditor(selectPublishStatus);
  const hasLive = useEditor(selectHasLive);
  const differs = useEditor(selectDiffersFromLive);
  const { restoreFocus } = useEditorUi();
  // A ref, not disabled state: disabling the focused button would drop focus to <body>.
  const pending = useRef(false);
  if (!publishable || !editable || !status) return null;

  const plan = planPublishActions(status, hasLive, differs);
  const run = (kind: PublishActionKind) => {
    if (kind === "unpublish") {
      confirm("unpublish");
      return;
    }
    if (pending.current) return;
    pending.current = true;
    void Promise.resolve(actions.changeStatus(kind === "queue" ? "queued_to_publish" : "draft")).finally(() => {
      pending.current = false;
      // The control that was used may have been replaced (Queue → "…" menu).
      restoreFocus();
    });
  };
  const disabled = hasConflict;
  const options = plan.secondary.map((kind) => ({ label: actionLabels[kind], onSelect: () => run(kind) }));
  // The header has no live-state line, so Revert to live version lives in this menu.
  if (hasLive && differs && actions.revertToLive) options.push({ label: "Revert to live version", onSelect: () => confirm("revert") });

  if (plan.primary) {
    return (
      <div className="contents" data-publish-actions="">
        {options.length > 0 ? (
          <SplitButton disabled={disabled} label={actionLabels[plan.primary]} onClick={() => run("queue")} options={options} />
        ) : (
          <Button disabled={disabled} onClick={() => run("queue")} variant="primary">{actionLabels[plan.primary]}</Button>
        )}
      </div>
    );
  }
  if (options.length === 0) return null;
  return (
    <div className="contents" data-publish-actions="">
    <Menu.Root>
      <Menu.Trigger aria-label="More publish options" className={cn(buttonVariants({ variant: "normal" }), "px-1.5")} disabled={disabled}>
        <MoreHorizontal aria-hidden="true" size={15} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" className="z-60 outline-none" sideOffset={4}>
          <Menu.Popup className={cn(popupClass, "min-w-46 p-1 text-ui")}>
            {options.map((option) => (
              <Menu.Item
                className="flex cursor-default items-center rounded-cms-sm px-2 py-1.5 outline-none data-highlighted:bg-cms-raised"
                key={option.label}
                onClick={option.onSelect}
              >
                {option.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
    </div>
  );
}

/** Explicit Save for sessions that do not autosave; a read-only notice for site-created records. */
export function SaveButton() {
  const { actions } = useEditorSource();
  const editable = useEditor(selectEditable);
  const publishable = useEditor(selectPublishable);
  const autosaves = useEditor(selectAutosaves);
  const busy = useEditor(selectBusy);
  const hasConflict = useEditor(selectHasConflict);
  const isDirty = useEditor(selectIsDirty);
  const isSaving = useEditor(selectIsSaving);
  if (!editable) {
    return (
      <Tooltip content={READ_ONLY_HINT} side="left">
        <span className="inline-flex items-center gap-1.5 text-ui text-cms-muted"><Lock aria-hidden="true" size={12} />Read-only<span className="sr-only">{READ_ONLY_HINT}</span></span>
      </Tooltip>
    );
  }
  if (autosaves) return null;
  return (
    <Tooltip content="Save changes (⌘S / Ctrl+S)">
      <Button disabled={busy || hasConflict || !isDirty} onClick={actions.save} variant={publishable ? "normal" : "primary"}>
        {isSaving ? "Saving…" : "Save"}
      </Button>
    </Tooltip>
  );
}

/**
 * Save failures and conflicts with their recovery action, and — separately —
 * a refused status change (the content is saved; the record just is not
 * queued/moved), which offers "Show field" and is dismissible.
 */
export function Alerts() {
  return (
    <>
      <SaveAlert />
      <StatusAlert />
    </>
  );
}

function StatusAlert() {
  const { actions } = useEditorSource();
  const { restoreFocus, showErrorField } = useEditorUi();
  const issue = useEditor(selectStatusIssue);
  const collection = useEditor(selectCollection);
  if (!issue) return null;
  const labelOf = (key: string) => collection?.fields.find((field) => field.key === key)?.label ?? key;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-cms-line-strong bg-cms-surface px-4 py-3 text-ui text-cms-text" role="alert">
      <AlertCircle aria-hidden="true" className="shrink-0 text-cms-draft" size={14} />
      <span className="min-w-0 flex-1">{describeStatusIssue(issue, labelOf)}</span>
      {issue.fields.length > 0 ? <Button onClick={showErrorField}>Show field</Button> : null}
      {actions.dismissStatusIssue ? (
        <Tooltip content="Dismiss">
          <BareIconButton aria-label="Dismiss" onClick={() => { actions.dismissStatusIssue?.(); restoreFocus(); }}>
            <X size={14} />
          </BareIconButton>
        </Tooltip>
      ) : null}
    </div>
  );
}

export function CompactIssueNavigation() {
  const { compact, issueProgress, showErrorField } = useEditorUi();
  const issue = useEditor(selectStatusIssue);
  if (!compact || !issue?.fields.length) return null;
  const next = issueProgress ? issueProgress.current % issueProgress.total + 1 : 1;
  return (
    <Button aria-label={`Next issue, ${next} of ${issue.fields.length}`} className="shrink-0 whitespace-nowrap px-2" onClick={showErrorField}>
      Next {next}/{issue.fields.length}
    </Button>
  );
}

function SaveAlert() {
  const { actions } = useEditorSource();
  const { confirm } = useEditorUi();
  const saveIssue = useEditor(selectSaveIssue);
  const hasConflict = useEditor(selectHasConflict);
  const autosaves = useEditor(selectAutosaves);
  const kind = useEditor(selectSaveIssueKind);
  const collection = useEditor(selectCollection);
  const isSaving = useEditor(selectIsSaving);
  const { showErrorField } = useEditorUi();
  const fieldCount = useEditor(selectFieldErrorCount);
  if (!saveIssue) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-cms-danger-line bg-cms-danger-surface px-4 py-3 text-ui text-cms-text" role="alert">
      <span className="min-w-0 flex-1">{describeSaveIssue(hasConflict ? "conflict" : kind, saveIssue, autosaves)}</span>
      {hasConflict && actions.reload ? <Button onClick={() => confirm("reload")}>Reload latest</Button> : null}
      {kind === "invalid" && fieldCount > 0 ? <Button onClick={showErrorField}>Show field</Button> : null}
      {kind === "missing" && actions.saveAsNew && collection && canCreate(collection) ? <Button disabled={isSaving} onClick={() => void actions.saveAsNew?.()}>Save as new item</Button> : null}
      {!hasConflict && kind !== "invalid" && kind !== "missing" && autosaves && actions.retry ? <Button onClick={actions.retry}>Retry</Button> : null}
    </div>
  );
}

// Re-renders only when its own props change; each slot below hands it a
// per-field record view, so a keystroke re-renders the edited field alone.
const MemoFieldControl = memo(FieldControl);

/**
 * The editable fields, grouped by task. Subscribes only to the field list and
 * the status-issue field; each field subscribes to its own value.
 */
export function Fields() {
  const collection = useEditor(selectCollection);
  const hasRecord = useEditor(selectHasRecord);
  const issue = useEditor(selectStatusIssue);
  const fieldErrors = useEditor(selectFieldErrors);
  if (!collection || !hasRecord) return null;
  const editable = isEditable(collection);
  // Every field a refused status change or refused save named shows its reason inline until edited.
  const errors = new Map<string, string>();
  for (const item of issue?.fields ?? []) errors.set(item.field, item.message);
  for (const item of fieldErrors) errors.set(item.field, item.message);
  return (
    <>
      {groupEditorFields(collection.fields, editable).map((group) => (
        <EditorSection key={group.title} level={3} title={group.title}>
          {group.fields.map((field) => (
            <FieldSlot editable={editable} error={errors.get(field.key)} field={field} fields={collection.fields} key={field.key} />
          ))}
        </EditorSection>
      ))}
    </>
  );
}

function FieldSlot({ editable, error, field, fields }: { editable: boolean; error?: string; field: CmsField; fields: readonly CmsField[] }) {
  const { actions } = useEditorSource();
  const key = field.key;
  const recordId = useEditor(selectRecordId);
  const collectionId = useEditor(selectCollectionId);
  const value = useEditor(useCallback((view: RecordSessionView) => view.record?.values[key], [key]));
  const liveValue = useEditor(useCallback((view: RecordSessionView) => view.record?.liveValues?.[key], [key]));
  const uploading = useEditor(useCallback((view: RecordSessionView) => (view.uploadingField === key ? key : null), [key]));
  const slugFromTitle = useEditor(
    useCallback(
      (view: RecordSessionView) => field.type === "slug" && editable && Boolean(view.collection && view.record && isSlugLinked(view.collection, view.record, slugInUse(view, key))),
      [editable, field.type, key]
    )
  );
  // Records pointing at this (slug) field's saved value: it can't change while they do.
  const references = useEditor(
    useCallback((view: RecordSessionView) => (field.type === "slug" && view.collection && referencedValueFields(view.collection.id).includes(key) && view.referenceUses?.length ? view.referenceUses : null), [field.type, key])
  );
  if (!recordId) return null;
  return (
    <MemoFieldControl
      collectionId={collectionId ?? undefined}
      error={error}
      field={field}
      fields={fields}
      onAssetUpload={actions.uploadAsset}
      onGalleryItemUpload={actions.uploadGalleryItem}
      onGalleryUpload={actions.uploadGallery}
      onUpdateValue={actions.updateValue}
      liveValue={liveValue}
      readOnly={!editable}
      recordId={recordId}
      references={references ?? undefined}
      slugFromTitle={slugFromTitle}
      uploadingField={uploading}
      value={value}
    />
  );
}

/** System metadata: publish status, timestamps, id. */
export function Details() {
  const publishable = useEditor(selectPublishable);
  const status = useEditor(selectPublishStatus);
  const createdAt = useEditor(selectCreatedAt);
  const modifiedAt = useEditor(selectModifiedAt);
  const id = useEditor(selectRecordId);
  const hasLive = useEditor(selectHasLive);
  return (
    <EditorSection level={3} title="Item details">
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {publishable && status ? <DetailRow label="Publish status"><StatusPill live={hasLive} status={status} /></DetailRow> : null}
        <DetailRow label="Created"><span className="tabular-nums">{formatDateTime(createdAt)}</span></DetailRow>
        <DetailRow label="Modified"><span className="tabular-nums">{formatDateTime(modifiedAt)}</span></DetailRow>
        <DetailRow label="Item ID"><code className="break-all">{id}</code></DetailRow>
      </div>
    </EditorSection>
  );
}

/** Incoming records, kept immediately above system metadata in the default layout. */
export function Relations() {
  const { actions } = useEditorSource();
  const collectionId = useEditor(selectCollectionId);
  const recordId = useEditor(selectRecordId);
  const uses = useEditor(selectReferenceUses);
  if (!collectionId || !recordId) return null;
  return <RecordRelations collectionId={collectionId} onOpen={actions.openReference} recordId={recordId} uses={uses} />;
}

/** The draft through the site's renderer (registry `preview`). */
export function Preview() {
  const collection = useEditor(selectCollection);
  const record = useEditor(selectRecord);
  if (!collection?.preview || !record) return null;
  return (
    <Suspense fallback={<p className="m-0 px-6 py-6 text-ui text-cms-subtle" role="status">Loading preview…</p>}>
      <RecordPreview collection={collection} record={record} />
    </Suspense>
  );
}

const tabClass = cn(
  "inline-flex h-6 pointer-coarse:min-h-10 items-center gap-1.5 rounded-cms px-2 text-ui text-cms-muted transition-colors hover:bg-cms-surface data-active:bg-cms-raised data-active:text-cms-text",
  focusRing
);

/**
 * The scrolling body: fields and details by default, with Write / Preview
 * tabs whenever the collection declares a registry `preview`.
 */
// A Tab stop (Base UI): its focus must show, inset so the scroll viewport never clips it.
const tabPanelClass = "flex min-h-0 flex-1 flex-col outline-none";

export function Content({ children }: { children?: ReactNode }) {
  const hasPreview = useEditor(selectHasPreview);
  const { view, setView } = useEditorUi();
  const body = children ?? (
    <>
      <Fields />
      <Relations />
      <Details />
    </>
  );

  if (!hasPreview) return <Layout.Body>{body}</Layout.Body>;

  return (
    <Tabs.Root className="flex min-h-0 flex-1 flex-col" onValueChange={(value) => setView(String(value))} value={view}>
      <Tabs.List aria-label="Editor view" className="flex min-h-header shrink-0 items-center gap-1 border-b border-cms-line px-3 py-1">
        <Tabs.Tab className={tabClass} value="write"><PenLine aria-hidden="true" size={13} />Write</Tabs.Tab>
        <Tabs.Tab className={tabClass} value="preview"><Eye aria-hidden="true" size={13} />Preview</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel className={tabPanelClass} value="write"><Layout.Body>{body}</Layout.Body></Tabs.Panel>
      <Tabs.Panel className={tabPanelClass} tabIndex={-1} value="preview"><Layout.Body><Preview /></Layout.Body></Tabs.Panel>
    </Tabs.Root>
  );
}

export function Duplicate() {
  const { actions } = useEditorSource();
  const collection = useEditor(selectCollection);
  const busy = useEditor(selectBusy);
  if (!collection || !isEditable(collection) || !canCreate(collection)) return null;
  return <Button disabled={busy} onClick={actions.duplicate}><Copy aria-hidden="true" size={13} />Duplicate</Button>;
}

/** Explicit-save sessions only: an autosaved record has nothing to discard. */
export function Discard() {
  const { actions } = useEditorSource();
  const { confirm } = useEditorUi();
  const editable = useEditor(selectEditable);
  const autosaves = useEditor(selectAutosaves);
  const isDirty = useEditor(selectIsDirty);
  const busy = useEditor(selectBusy);
  if (!editable || autosaves || !isDirty || !actions.discard) return null;
  return <Button disabled={busy} onClick={() => confirm("discard")}><RotateCcw aria-hidden="true" size={13} />Discard changes</Button>;
}

export function Delete() {
  const { confirm } = useEditorUi();
  const busy = useEditor(selectBusy);
  return <Button className="ml-auto" variant="danger-subtle" disabled={busy} onClick={() => confirm("delete")}><Trash2 aria-hidden="true" size={13} />Delete</Button>;
}

const selectLoadError = (view: RecordSessionView) => view.loadError;

/**
 * Placeholder while the workspace fetches the selected record. A failed fetch
 * says so, with Retry, instead of loading forever; Back stays available.
 */
export function Loading() {
  const { guard } = useNavigationGuard();
  const { session } = useWorkspaceActions();
  const loadError = useRecordSession(selectLoadError);
  return (
    <div aria-busy={loadError ? undefined : "true"} className="flex min-h-0 min-w-0 flex-1 flex-col bg-cms-bg">
      <PanelHeader>
        <Tooltip content="Back to table">
          <BareIconButton aria-label="Back to table" onClick={() => guard(() => session.select(null))}>
            <ArrowLeft size={15} />
          </BareIconButton>
        </Tooltip>
      </PanelHeader>
      <div className="grid flex-1 place-items-center p-8 text-center">
        {loadError ? (
          <div className="grid justify-items-center gap-3" role="alert">
            <p className="m-0 text-ui text-cms-text">This record could not be loaded. {loadError}</p>
            <div className="flex gap-2">
              <Button onClick={session.retryLoad}>Retry</Button>
              <Button onClick={() => guard(() => session.select(null))}>Back to table</Button>
            </div>
          </div>
        ) : (
          <p className="m-0 text-ui text-cms-subtle" role="status">Loading record…</p>
        )}
      </div>
    </div>
  );
}

/** The default arrangement of the parts. */
export function DefaultLayout() {
  return (
    <Root>
      <Header>
        <Heading>
          <Back />
          <Title />
        </Heading>
        <Actions>
          <StatusLine>
            <SaveState />
            <LiveState />
            <CompactIssueNavigation />
          </StatusLine>
          <Status />
          <PublishActions />
          <SaveButton />
          <MoreActions />
        </Actions>
      </Header>
      <Alerts />
      <Content />
      <Footer>
        <Duplicate />
        <Discard />
        <Delete />
      </Footer>
    </Root>
  );
}

export { useLocalSource } from "./local-source";
