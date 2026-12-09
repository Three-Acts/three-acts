import { useId, useState, type FormEvent, type ReactNode } from "react";
import { slugify } from "@three-acts/agency";
import { Button, Input, Modal } from "../atoms";
import { fieldRefusal } from "./dialog-errors";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_HINT = "Use lowercase letters, numbers and hyphens.";

type Errors = Partial<Record<"name" | "slug" | "siteUrl", string>>;

/**
 * A form in a dialog that keeps what was typed when the request fails. A
 * refusal about one field shows under that field; anything else goes to
 * `onFailure` (a toast with Try again), and the dialog stays open. The
 * caller gives each opening a new `key`, so every dialog starts empty.
 */
function useDialogForm<T>(submit: () => Promise<T>, onDone: (result: T) => void, onFailure: (retry: () => void) => void, fieldMessage?: (refusal: { field: string; code: string; message: string }) => string) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  async function run() {
    setBusy(true);
    try {
      const result = await submit();
      onDone(result);
    } catch (error) {
      const refusal = fieldRefusal(error);
      if (refusal && ["name", "slug", "siteUrl"].includes(refusal.field)) {
        setErrors({ [refusal.field]: fieldMessage?.(refusal) ?? refusal.message });
      } else {
        onFailure(() => void run());
      }
    } finally {
      setBusy(false);
    }
  }
  return { busy, errors, setErrors, run };
}

/** The form inside the dialog. Its submit button is in the dialog's footer, tied to it by `form={formId}`. */
function DialogForm({ busy, busyLabel, children, formId, onSubmit }: { busy: boolean; busyLabel: string; children: ReactNode; formId: string; onSubmit: (event: FormEvent) => void }) {
  return (
    <form aria-busy={busy || undefined} className="flex flex-col gap-3" id={formId} noValidate onSubmit={onSubmit}>
      {children}
      <span aria-live="polite" className="sr-only">{busy ? busyLabel : ""}</span>
    </form>
  );
}

function footer({ busy, busyLabel, canSubmit, formId, onCancel, submitLabel }: { busy: boolean; busyLabel: string; canSubmit: boolean; formId: string; onCancel: () => void; submitLabel: string }) {
  return (
    <>
      <Button disabled={busy} onClick={onCancel}>Cancel</Button>
      <Button disabled={busy || !canSubmit} form={formId} type="submit" variant="primary">{busy ? busyLabel : submitLabel}</Button>
    </>
  );
}

type NewWorkspaceDialogProps = {
  create: (input: { name: string; slug: string }) => Promise<void>;
  onClose: () => void;
  onFailure: (name: string, retry: () => void) => void;
  open: boolean;
};

/** Name a new client workspace; its address follows the name until edited. */
export function NewWorkspaceDialog({ create, onClose, onFailure, open }: NewWorkspaceDialogProps) {
  const formId = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const form = useDialogForm(
    () => create({ name: name.trim(), slug }),
    () => onClose(),
    (retry) => onFailure(name.trim(), retry),
    (refusal) => refusal.code === "address_taken" ? `Another workspace already uses ${slug}. Choose a different address.` : refusal.message
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!SLUG.test(slug)) return form.setErrors({ slug: SLUG_HINT });
    void form.run();
  }

  return (
    <Modal className="w-110" footer={footer({ busy: form.busy, busyLabel: "Creating…", canSubmit: Boolean(name.trim() && slug), formId, onCancel: onClose, submitLabel: "Create workspace" })} onClose={onClose} open={open} title="New workspace">
      <DialogForm busy={form.busy} busyLabel="Creating…" formId={formId} onSubmit={submit}>
        <Input
          autoFocus
          fieldClassName="mb-0"
          disabled={form.busy}
          error={form.errors.name}
          label="Workspace name"
          onChange={(event) => {
            setName(event.target.value);
            if (!slugEdited) setSlug(slugify(event.target.value));
            form.setErrors({});
          }}
          placeholder="e.g. Harbour & Co"
          required
          value={name}
        />
        <Input
          description={form.errors.slug ? undefined : "Lowercase letters, numbers and hyphens. Used in links to this workspace."}
          fieldClassName="mb-0"
          disabled={form.busy}
          error={form.errors.slug}
          label="Workspace address"
          onChange={(event) => {
            setSlug(event.target.value.toLowerCase());
            setSlugEdited(true);
            form.setErrors({});
          }}
          placeholder="workspace-address"
          required
          value={slug}
        />
      </DialogForm>
    </Modal>
  );
}

type RenameWorkspaceDialogProps = {
  current: string;
  onClose: () => void;
  onFailure: (retry: () => void) => void;
  open: boolean;
  rename: (name: string) => Promise<void>;
};

/** A workspace's display name. Its address stays; that changes in Workspace settings. */
export function RenameWorkspaceDialog({ current, onClose, onFailure, open, rename }: RenameWorkspaceDialogProps) {
  const formId = useId();
  const [name, setName] = useState(current);
  const form = useDialogForm(() => rename(name.trim()), () => onClose(), onFailure);
  const canSubmit = Boolean(name.trim()) && name.trim() !== current;

  return (
    <Modal className="w-110" footer={footer({ busy: form.busy, busyLabel: "Saving…", canSubmit, formId, onCancel: onClose, submitLabel: "Save" })} onClose={onClose} open={open} title={`Rename ${current}`}>
      <DialogForm busy={form.busy} busyLabel="Saving…" formId={formId} onSubmit={(event) => { event.preventDefault(); void form.run(); }}>
        <Input
          autoFocus
          fieldClassName="mb-0"
          disabled={form.busy}
          error={form.errors.name}
          label="Workspace name"
          onChange={(event) => {
            setName(event.target.value);
            form.setErrors({});
          }}
          // Renaming usually means replacing: start with the old name selected.
          onFocus={(event) => event.currentTarget.select()}
          required
          value={name}
        />
      </DialogForm>
    </Modal>
  );
}

type NewSiteDialogProps = {
  create: (input: { name: string; slug: string; siteUrl?: string }) => Promise<void>;
  onClose: () => void;
  onFailure: (name: string, retry: () => void) => void;
  open: boolean;
  workspace: { name: string; slug: string };
};

/** Add a site to a client workspace. A site without a website yet reads “CMS only”. */
export function NewSiteDialog({ create, onClose, onFailure, open, workspace }: NewSiteDialogProps) {
  const formId = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [siteUrl, setSiteUrl] = useState("");
  const website = siteUrl.trim() && siteUrl.trim() !== "https://" ? siteUrl.trim() : undefined;
  const form = useDialogForm(
    () => create({ name: name.trim(), slug, ...(website ? { siteUrl: website } : {}) }),
    () => onClose(),
    (retry) => onFailure(name.trim(), retry),
    (refusal) => refusal.code === "address_taken" ? `Another site in ${workspace.name} already uses ${slug}. Choose a different address.` : refusal.message
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!SLUG.test(slug)) return form.setErrors({ slug: SLUG_HINT });
    if (website && !/^https:\/\/[^\s/]+\.[^\s/]+\/?$/.test(website) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(website)) {
      return form.setErrors({ siteUrl: "Enter the full address, starting with https://" });
    }
    void form.run();
  }

  return (
    <Modal className="w-110" footer={footer({ busy: form.busy, busyLabel: "Creating…", canSubmit: Boolean(name.trim() && slug), formId, onCancel: onClose, submitLabel: "Create site" })} onClose={onClose} open={open} title={`New site in ${workspace.name}`}>
      <DialogForm busy={form.busy} busyLabel="Creating…" formId={formId} onSubmit={submit}>
        <Input
          autoFocus
          fieldClassName="mb-0"
          disabled={form.busy}
          error={form.errors.name}
          label="Site name"
          onChange={(event) => {
            setName(event.target.value);
            if (!slugEdited) setSlug(slugify(event.target.value));
            form.setErrors({});
          }}
          placeholder="e.g. Spring launch"
          required
          value={name}
        />
        <Input
          description={form.errors.slug ? undefined : `Used in CMS links, like /workspaces/${workspace.slug}/${slug || "spring-launch"}.`}
          fieldClassName="mb-0"
          disabled={form.busy}
          error={form.errors.slug}
          label="Site address"
          onChange={(event) => {
            setSlug(event.target.value.toLowerCase());
            setSlugEdited(true);
            form.setErrors({});
          }}
          placeholder="site-address"
          required
          value={slug}
        />
        <Input
          description={form.errors.siteUrl ? undefined : "Leave empty if the site isn’t live yet. Its card then reads “CMS only”."}
          fieldClassName="mb-0"
          disabled={form.busy}
          error={form.errors.siteUrl}
          inputMode="url"
          label="Website address"
          onChange={(event) => {
            setSiteUrl(event.target.value);
            form.setErrors({});
          }}
          placeholder="https://"
          type="url"
          value={siteUrl}
        />
      </DialogForm>
    </Modal>
  );
}
