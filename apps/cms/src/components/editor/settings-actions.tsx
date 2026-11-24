import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { cn } from "@three-acts/utils";
import type { CmsCollectionSummary, CmsRecord, PublishStatus } from "../../cms/types";
import { hasPublishWorkflow } from "../../lib/records";
import { focusRing } from "../atoms";
import * as RecordEditor from "./record-editor";

type SettingsRecordState = {
  draft: CmsRecord | null;
  isDirty: boolean;
  isSaving: boolean;
  hasConflict: boolean;
  uploadingField: string | null;
  discard: () => Promise<void> | void;
  revertToLive: () => Promise<unknown>;
};

const noop = () => {};

type RequestedStatus = Exclude<PublishStatus, "published">;

/** Why the screen cannot save right now, and how to show the user where to fix it. */
export type SaveBlock = { reason: string; show: () => void };

/**
 * The publish header for a settings screen (Site settings, a page's SEO):
 * the same parts as the record editor — save state and what it means for the
 * live site, the status, contextual Queue to publish / Move to draft /
 * Unpublish / Revert to live version — plus an explicit Save. Save stores a
 * draft and never changes the status; a status action saves the current
 * values with the new status in one request. ⌘S / Ctrl+S saves from
 * anywhere on the screen.
 *
 * `onSave` is the screen's own save, so its validation (page path, JSON-LD)
 * runs before any request: called with no status for Save, or with the
 * target status for a publish action. Nothing here is ever a silent no-op:
 * - `blocked` (e.g. invalid JSON-LD): the header names the reason, and Save,
 *   a publish action or ⌘S shows the field to fix instead of saving;
 * - a save already in flight: the request runs as soon as it lands.
 */
export function SettingsPublishActions({
  blocked = null,
  collection,
  onSave,
  settings,
  title
}: {
  blocked?: SaveBlock | null;
  /** The screen's title: given, this renders the whole header row (title and save state, then the actions). */
  title?: ReactNode;
  collection: CmsCollectionSummary;
  onSave: (status?: RequestedStatus) => Promise<unknown> | void;
  settings: SettingsRecordState;
}) {
  // A request made while a save is in flight; run once it lands (fresh closures after the commit).
  const deferred = useRef<{ status?: RequestedStatus } | null>(null);
  const request = (status?: RequestedStatus) => {
    if (blocked) {
      blocked.show();
      return;
    }
    if (settings.isSaving) {
      deferred.current = { status };
      return;
    }
    return onSave(status);
  };
  useEffect(() => {
    if (settings.isSaving || !deferred.current) return;
    const { status } = deferred.current;
    deferred.current = null;
    if (blocked) blocked.show();
    else if (status || settings.isDirty) void onSave(status);
  });

  const source = RecordEditor.useLocalSource(
    {
      collection,
      record: settings.draft,
      isDirty: settings.isDirty,
      isSaving: settings.isSaving,
      saveIssue: settings.hasConflict ? "This record was changed elsewhere. Reload it to see the latest version before saving again." : null,
      hasConflict: settings.hasConflict,
      uploadingField: settings.uploadingField
    },
    {
      back: noop,
      updateValue: noop,
      uploadAsset: noop,
      uploadGallery: noop,
      uploadGalleryItem: noop,
      save: () => void request(),
      changeStatus: (status) => request(status),
      revertToLive: () => void settings.revertToLive(),
      reload: () => void settings.discard(),
      duplicate: noop,
      delete: noop
    }
  );
  const publishable = useMemo(() => hasPublishWorkflow(collection), [collection]);
  const compact = RecordEditor.useCompactEditor();
  if (!settings.draft) return (title ?? null) as ReactNode;
  const statusLine = (
    <RecordEditor.StatusLine>
      <RecordEditor.SaveState />
      {blocked ? (
        <button className={cn("inline-flex items-center gap-1 rounded-cms-sm font-medium text-cms-danger underline decoration-cms-danger/50 underline-offset-2 hover:decoration-cms-danger", focusRing)} onClick={blocked.show} type="button">
          <AlertTriangle aria-hidden="true" size={12} />
          {blocked.reason}
        </button>
      ) : publishable ? (
        <RecordEditor.LiveState />
      ) : null}
    </RecordEditor.StatusLine>
  );
  const actions = (
    <div className="flex shrink-0 items-center gap-2">
      <RecordEditor.Status />
      <RecordEditor.PublishActions />
      <RecordEditor.SaveButton />
    </div>
  );
  return (
    <RecordEditor.Provider source={source}>
      {/* Compact screens: a status glyph, the live line for screen readers, Revert in the publish menu — like the record editor. */}
      <RecordEditor.Scope compact={compact} saveShortcut>
        {title ? (
          // The record editor's header: the title on the left; save state, status and actions on the right.
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="min-w-0 flex-1 basis-48">{title}</div>
            <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
              {statusLine}
              {actions}
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
            {statusLine}
            {actions}
          </div>
        )}
      </RecordEditor.Scope>
    </RecordEditor.Provider>
  );
}
