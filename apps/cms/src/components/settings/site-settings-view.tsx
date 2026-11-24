import { Fragment, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, Settings2 } from "lucide-react";
import { cn } from "@three-acts/utils";
import { Field } from "@base-ui/react/field";
import { useCmsBackend } from "../../cms/backend-context";
import type { CmsField } from "../../cms/types";
import { parseSchemaMarkup } from "../../cms/types";
import { formatDateTime } from "../../lib/format";
import { useSettingsRecord } from "../../hooks/use-settings-record";
import { SettingsPublishActions } from "../editor/settings-actions";
import { Button, ConfirmDialog, focusRing, forcedCurrentClass, FormField, PanelHeader, ScrollArea, Select, StatusBadge, Textarea } from "../atoms";
import { DetailRow, EditorSection, FieldControl } from "../editor";
import type { SettingsViewProps } from "./index";
import { MediaSettingsView } from "./redirect-settings-view";
import { RedirectSettingsView } from "./redirect-settings-view";

/** Field keys per section, in display order. Unknown keys are skipped; unlisted fields land in "Other". */
const SECTIONS: Array<{ title: string; keys: string[] }> = [
  { title: "General", keys: ["siteName", "locale"] },
  { title: "Search engines", keys: ["defaultMetaDescription", "allowIndexing"] },
  { title: "Social", keys: ["defaultOgImage", "twitterHandle"] },
  { title: "Brand", keys: ["favicon"] }
];

const SCHEMA_KEY = "schemaMarkup";
const HIDDEN_KEYS = new Set(["titleTemplate"]);
type SiteSection = "general" | "redirects" | "media";
const ignoreDirtyChange = () => {};

export function SiteSettingsView({ collection, onDirtyChange, onSaved, redirectCollection, mediaCollection }: SettingsViewProps) {
  const { data } = useCmsBackend();
  const settingsRecord = useSettingsRecord({ collection, onDirtyChange: ignoreDirtyChange, onSaved });
  const { draft, isDirty, lastSaved, load, reportError, save, updateValue, uploadAsset, uploadGallery, uploadGalleryItem, uploadingField } = settingsRecord;
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [activeSection, setActiveSection] = useState<SiteSection>("general");
  const [nestedDirty, setNestedDirty] = useState(false);
  const [pendingSection, setPendingSection] = useState<SiteSection | null>(null);
  // The structured-data field, shown (scrolled to and focused) when it blocks a save.
  const schemaFieldRef = useRef<HTMLDivElement>(null);

  // General's hook remains mounted while another section is visible. Aggregate
  // its draft with the nested editor instead of letting two hooks overwrite the
  // workspace guard's one dirty flag.
  useEffect(() => onDirtyChange(isDirty || nestedDirty), [isDirty, nestedDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  function handleSectionChange(section: SiteSection) {
    if (section === activeSection) return;
    if (isDirty || nestedDirty) {
      setPendingSection(section);
    } else {
      setActiveSection(section);
    }
  }

  const layoutProps = {
    activeSection,
    onSectionChange: handleSectionChange,
    showMedia: Boolean(mediaCollection),
    showRedirects: Boolean(redirectCollection),
    navigationGuard: (
      <ConfirmDialog
        confirmLabel="Discard"
        description="You have unsaved changes in this section. Discard them and switch sections?"
        onConfirm={() => {
          load(lastSaved);
          setNestedDirty(false);
          if (pendingSection) setActiveSection(pendingSection);
        }}
        onOpenChange={(open) => {
          if (!open) setPendingSection(null);
        }}
        open={pendingSection !== null}
        title="Discard unsaved settings?"
      />
    )
  };

  // A singleton: whatever the collection holds first is the site's settings.
  useEffect(() => {
    let isMounted = true;

    data
      .listRecords(collection.id, { limit: 1 })
      .then(({ records }) => {
        if (isMounted) {
          load(records[0] ?? null);
        }
      })
      .catch((error) => {
        if (isMounted) {
          reportError(error, "Unable to load site settings");
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [collection.id, data, load, reportError]);

  if (activeSection === "redirects" && redirectCollection) {
    return (
      <SiteSettingsLayout {...layoutProps}>
        <RedirectSettingsView collection={redirectCollection} onDirtyChange={setNestedDirty} onSaved={onSaved} />
      </SiteSettingsLayout>
    );
  }

  if (activeSection === "media" && mediaCollection) {
    return (
      <SiteSettingsLayout {...layoutProps}>
        <MediaSettingsView collection={mediaCollection} onDirtyChange={setNestedDirty} onSaved={onSaved} />
      </SiteSettingsLayout>
    );
  }

  async function handleCreate() {
    setIsCreating(true);

    try {
      load(await data.createRecord(collection.id));
      onSaved();
    } catch (error) {
      reportError(error, "Unable to create site settings");
    } finally {
      setIsCreating(false);
    }
  }

  if (isLoading) {
    return (
      <SiteSettingsLayout {...layoutProps}>
        <SettingsShell title={collection.label}>
        <div aria-busy="true" className="grid flex-1 place-items-center p-8 text-center">
          <p className="m-0 text-ui text-cms-subtle">Loading site settings…</p>
        </div>
        </SettingsShell>
      </SiteSettingsLayout>
    );
  }

  if (!draft) {
    return (
      <SiteSettingsLayout {...layoutProps}>
        <SettingsShell title={collection.label}>
        <div className="grid flex-1 place-items-center p-8">
          <div className="grid max-w-sm justify-items-center gap-3 text-center">
            <span className="grid size-9 place-items-center rounded-cms-lg bg-cms-surface text-cms-muted shadow-cms-control">
              <Settings2 size={16} aria-hidden="true" />
            </span>
            <div className="grid gap-1">
              <p className="m-0 text-ui-lg font-semibold text-cms-text">No site settings yet</p>
              <p className="m-0 text-ui text-cms-subtle">
                Create them to set the site name, title template, and the SEO and social defaults every page falls back to.
              </p>
            </div>
            <Button disabled={isCreating} onClick={handleCreate} variant="primary">
              {isCreating ? "Creating…" : "Create site settings"}
            </Button>
          </div>
        </div>
        </SettingsShell>
      </SiteSettingsLayout>
    );
  }

  const fieldsByKey = new Map(collection.fields.map((field) => [field.key, field] as const));
  const sectionedKeys = new Set([...SECTIONS.flatMap((section) => section.keys), SCHEMA_KEY, ...HIDDEN_KEYS]);
  const otherFields = collection.fields.filter((field) => !sectionedKeys.has(field.key));
  const schemaField = fieldsByKey.get(SCHEMA_KEY);
  const schemaText = String(draft.values[SCHEMA_KEY] ?? "");
  const schemaResult = parseSchemaMarkup(schemaText);

  function renderField(field: CmsField) {
    // `draft` is non-null past the early returns above; re-narrow for the closure.
    if (!draft) {
      return null;
    }

    return (
      <Fragment key={field.key}>
        <FieldControl
          field={field}
          onAssetUpload={uploadAsset}
          onGalleryItemUpload={uploadGalleryItem}
          onGalleryUpload={uploadGallery}
          onUpdateValue={updateValue}
          liveValue={draft.liveValues ? draft.liveValues[field.key] : undefined}
          recordId={draft.id}
          uploadingField={uploadingField}
          value={draft.values[field.key]}
        />
      </Fragment>
    );
  }

  function handleFormatSchema() {
    if (schemaResult.ok && schemaResult.value.length > 0) {
      const value = schemaResult.value.length === 1 ? schemaResult.value[0] : schemaResult.value;
      updateValue(SCHEMA_KEY, JSON.stringify(value, null, 2));
    }
  }

  // The API rejects invalid JSON-LD on every save, so block it here: the
  // header names the reason, and Save / Queue / ⌘S take the editor to the field.
  const saveBlock = schemaResult.ok
    ? null
    : {
        reason: "Fix the structured data first",
        show: () => {
          const textarea = schemaFieldRef.current?.querySelector("textarea");
          textarea?.scrollIntoView({ block: "center" });
          textarea?.focus({ preventScroll: true });
        }
      };

  return (
    <SiteSettingsLayout {...layoutProps}>
    <SettingsShell
      // Save stores a draft; publishing is the explicit Queue to publish action (never a side effect of Save).
      // ⌘S / Ctrl+S is handled by the header actions, from anywhere on the screen.
      header={
        <SettingsPublishActions
          blocked={saveBlock}
          collection={collection}
          onSave={(status) => save(status)}
          settings={settingsRecord}
          title={<SettingsTitle>{collection.label}</SettingsTitle>}
        />
      }
      title={collection.label}
    >
      <ScrollArea className="min-h-0 flex-1" viewportClassName="[overflow-anchor:none]">
        {/* Same readable column as the record editor (RecordEditorLayout.Body). */}
        <div className="w-full">
          {SECTIONS.map((section) => {
            const fields = section.keys.flatMap((key) => {
              const field = fieldsByKey.get(key);
              return field ? [field] : [];
            });

            return fields.length > 0 ? (
              <EditorSection key={section.title} title={section.title}>
                {fields.map(renderField)}
              </EditorSection>
            ) : null;
          })}

          {schemaField ? (
            <EditorSection title="Structured data">
              <div ref={schemaFieldRef}>
              <FormField description={schemaField.helpText} label={schemaField.label} required={schemaField.required}>
                <Textarea
                  aria-invalid={!schemaResult.ok || undefined}
                  className={cn(
                    "min-h-44 resize-y font-mono leading-5",
                    !schemaResult.ok && "border-cms-danger focus-visible:border-cms-danger"
                  )}
                  onChange={(event) => updateValue(SCHEMA_KEY, event.target.value)}
                  placeholder={'{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Three Acts"\n}'}
                  spellCheck={false}
                  value={schemaText}
                />
                <div className="flex min-h-6 flex-wrap items-center justify-between gap-3">
                  {schemaResult.ok ? (
                    <span className="text-ui text-cms-subtle">
                      {schemaResult.value.length === 0
                        ? "No structured data."
                        : `Valid JSON-LD · ${schemaResult.value.length} object${schemaResult.value.length === 1 ? "" : "s"}`}
                    </span>
                  ) : (
                    <span className="inline-flex min-w-0 items-start gap-1.5 text-ui text-cms-danger" role="alert">
                      <AlertTriangle aria-hidden="true" className="mt-0.5 shrink-0" size={12} />
                      {schemaResult.error}
                    </span>
                  )}
                  <Button
                    className="shrink-0"
                    disabled={!schemaResult.ok || schemaResult.value.length === 0}
                    onClick={handleFormatSchema}
                    variant="ghost"
                  >
                    Format
                  </Button>
                </div>
              </FormField>
              </div>
            </EditorSection>
          ) : null}

          {otherFields.length > 0 ? <EditorSection title="Other">{otherFields.map(renderField)}</EditorSection> : null}

          <EditorSection title="Item details">
            <div className="grid grid-cols-2 gap-x-6 gap-y-4">
              <DetailRow label="Publish status">
                <StatusBadge live={Boolean(draft.liveValues)} status={draft.publishStatus} />
              </DetailRow>
              <DetailRow label="Modified">
                <span className="tabular-nums">{formatDateTime(draft.modifiedAt)}</span>
              </DetailRow>
            </div>
          </EditorSection>
        </div>
      </ScrollArea>
    </SettingsShell>
    </SiteSettingsLayout>
  );
}

function SiteSettingsLayout({
  activeSection,
  children,
  navigationGuard,
  onSectionChange,
  showMedia,
  showRedirects
}: {
  activeSection: SiteSection;
  children: ReactNode;
  navigationGuard: ReactNode;
  onSectionChange: (section: SiteSection) => void;
  showMedia: boolean;
  showRedirects: boolean;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
      <Field.Root className="grid shrink-0 gap-1.5 border-b border-cms-line-strong px-3 py-2 lg:hidden">
        <Field.Label className="text-ui font-medium text-cms-muted">Site settings section</Field.Label>
        <Select
          onValueChange={(section) => onSectionChange(section as SiteSection)}
          options={[
            { label: "General", value: "general" },
            ...(showRedirects ? [{ label: "Redirects", value: "redirects" }] : []),
            ...(showMedia ? [{ label: "Media", value: "media" }] : [])
          ]}
          value={activeSection}
        />
      </Field.Root>
      <aside aria-label="Site settings sections" className="hidden w-pane shrink-0 flex-col border-r border-cms-line-strong bg-cms-bg lg:flex">
        <PanelHeader>
          <span className="text-ui-lg font-semibold text-cms-text">Site settings</span>
        </PanelHeader>
        <nav className="grid gap-0.5 p-2" aria-label="Site settings sections">
          <button
            aria-current={activeSection === "general" ? "page" : undefined}
            className={cn("min-h-7 pointer-coarse:min-h-10 rounded-cms px-2 py-1 text-left text-ui", focusRing, activeSection === "general" ? cn("bg-cms-raised font-medium text-cms-text", forcedCurrentClass) : "text-cms-muted hover:bg-cms-surface hover:text-cms-text")}
            onClick={() => onSectionChange("general")}
            type="button"
          >
            General
          </button>
          {showRedirects ? (
            <button
              aria-current={activeSection === "redirects" ? "page" : undefined}
              className={cn("min-h-7 pointer-coarse:min-h-10 rounded-cms px-2 py-1 text-left text-ui", focusRing, activeSection === "redirects" ? cn("bg-cms-raised font-medium text-cms-text", forcedCurrentClass) : "text-cms-muted hover:bg-cms-surface hover:text-cms-text")}
              onClick={() => onSectionChange("redirects")}
              type="button"
            >
              Redirects
            </button>
          ) : null}
          {showMedia ? (
            <button
              aria-current={activeSection === "media" ? "page" : undefined}
              className={cn("min-h-7 pointer-coarse:min-h-10 rounded-cms px-2 py-1 text-left text-ui", focusRing, activeSection === "media" ? cn("bg-cms-raised font-medium text-cms-text", forcedCurrentClass) : "text-cms-muted hover:bg-cms-surface hover:text-cms-text")}
              onClick={() => onSectionChange("media")}
              type="button"
            >
              Media
            </button>
          ) : null}
        </nav>
      </aside>
      {children}
      {navigationGuard}
    </div>
  );
}

/** The screen's frame. `header` replaces the plain title row (the publish header renders the title itself). */
function SettingsShell({ children, header, title }: { children: ReactNode; header?: ReactNode; title: string }) {
  return (
    <section aria-label={title} className="flex min-h-0 min-w-0 flex-1 flex-col bg-cms-bg">
      <PanelHeader className="h-auto min-h-header flex-wrap justify-between gap-y-2 py-1">
        {header ?? <SettingsTitle>{title}</SettingsTitle>}
      </PanelHeader>
      {children}
    </section>
  );
}

function SettingsTitle({ children }: { children: ReactNode }) {
  return <h1 className="m-0 min-w-0 truncate text-title font-semibold text-cms-text">{children}</h1>;
}
