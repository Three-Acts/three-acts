import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Copy, Download, FileText, Gauge, Mail, Trash2 } from "lucide-react";
import { cn } from "@three-acts/utils";
import { formatDateTime } from "../../lib/format";
import { getRecordTitle } from "../../lib/records";
import { useRecordSession, useWorkspaceActions, type RecordSessionView } from "../../workspace";
import { useNavigationGuard } from "../../workspace/navigation";
import { BareIconButton, Button, ConfirmDialog, ScrollArea, Tooltip, useToast } from "../atoms";
import { buttonVariants, focusRing } from "../atoms/styles";
import { EditorSection } from "../editor/editor-section";
import * as Layout from "../editor/record-editor-layout";
import { SettingsHeader } from "../editor/settings-header";
import { attachmentName, consentText, deleteSubmissionDescription, formLabel, replyHref, submissionSourceNote } from "./submissions";

const selectRecord = (view: RecordSessionView) => view.record;
const selectCollection = (view: RecordSessionView) => view.collection;

/**
 * A form submission, read like a message: what they wrote, who sent it, the
 * other fields the form asked for, then where it came from. Submissions come
 * from the site and can't be edited: Reply opens an email to the sender, and
 * Delete removes it (and its attachment) after a confirmation.
 */
export function SubmissionPane() {
  const record = useRecordSession(selectRecord);
  const collection = useRecordSession(selectCollection);
  const { list, session } = useWorkspaceActions();
  const { guard } = useNavigationGuard();
  const toast = useToast();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const rootRef = useRef<HTMLElement>(null);

  // Opening a submission lands on its title, as opening a record does.
  const recordId = record?.id;
  useEffect(() => {
    if (!recordId) return;
    rootRef.current?.querySelector<HTMLElement>("[data-record-heading]")?.focus({ preventScroll: true });
  }, [recordId]);

  if (!record || !collection) {
    return (
      <section aria-busy="true" className="grid min-w-0 flex-1 place-items-center bg-cms-bg p-8 text-center">
        <p className="m-0 text-ui text-cms-subtle" role="status">Loading submission…</p>
      </section>
    );
  }

  const values = record.values;
  const sender = getRecordTitle(collection, record);
  const email = String(values.email ?? "");
  const formName = formLabel(collection, values.form);
  const message = String(values.message ?? "").trim();
  const attachment = String(values.attachment ?? "");
  const received = String(values.submittedAt || record.createdAt);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(email);
      toast.push({ tone: "success", title: "Email address copied" });
    } catch {
      toast.push({ tone: "error", title: "Couldn’t copy the email address", description: email });
    }
  };

  return (
    <Layout.Root aria-label={`Submission from ${sender}`} id="record-editor" ref={rootRef}>
      <SettingsHeader
        action={
          email ? (
            <a className={buttonVariants({ size: "sm", variant: "normal" })} href={replyHref(email, formName)}>
              <Mail aria-hidden="true" size={13} />
              Reply
            </a>
          ) : null
        }
        leading={
          <span className="xl:hidden">
            <Tooltip content="Back to submissions">
              <BareIconButton aria-label="Back to submissions" onClick={() => guard(() => session.select(null))}>
                <ArrowLeft size={16} />
              </BareIconButton>
            </Tooltip>
          </span>
        }
        more={[
          ...(email ? [{ label: "Copy email address", icon: <Copy aria-hidden="true" size={13} />, onSelect: () => void copyEmail() }] : []),
          { label: "Export as CSV", icon: <Download aria-hidden="true" size={13} />, onSelect: () => list.exportRecords([record]) }
        ]}
        title={sender}
      />

      <ScrollArea className="min-h-0 flex-1">
        {message ? (
          <EditorSection title="Message">
            <p className="m-0 whitespace-pre-wrap rounded-cms border border-cms-line bg-cms-surface px-4 py-3 text-ui leading-6 text-cms-text">{message}</p>
          </EditorSection>
        ) : null}

        <EditorSection title="Sender">
          <Details>
            <Detail label="Name">{sender}</Detail>
            <Detail label="Email">
              {email ? (
                <a className={cn("rounded-cms-sm text-cms-text underline underline-offset-2 hover:text-cms-accent", focusRing)} href={`mailto:${email}`}>
                  {email}
                </a>
              ) : (
                "—"
              )}
            </Detail>
            <Detail label="Received"><span className="tabular-nums">{formatDateTime(received)}</span></Detail>
          </Details>
        </EditorSection>

        <EditorSection title="Fields">
          <Details>
            {values.company ? <Detail label="Company">{String(values.company)}</Detail> : null}
            {values.phone ? <Detail label="Phone">{String(values.phone)}</Detail> : null}
            <Detail label="Consent">{consentText(values.consent)}</Detail>
            {attachment ? <Detail label="Attachment"><AttachmentChip url={attachment} /></Detail> : null}
          </Details>
        </EditorSection>

        <EditorSection title="Submission">
          <Details>
            <Detail label="Form">{formName || "—"}</Detail>
            <Detail label="Submission ID"><code className="font-mono text-ui">{String(values.submissionId || record.id)}</code></Detail>
            {values.score !== undefined && values.score !== null && values.score !== "" ? (
              <Detail label="Lead score">
                <span className="inline-flex items-center gap-1.5 text-cms-accent tabular-nums">
                  <Gauge aria-hidden="true" size={13} />
                  {String(values.score)}
                </span>
              </Detail>
            ) : null}
          </Details>
        </EditorSection>
      </ScrollArea>

      <Layout.Footer className="h-11 flex-nowrap justify-between gap-3 py-0">
        <p className="m-0 min-w-0 truncate text-ui text-cms-subtle">{submissionSourceNote(formName)}</p>
        <Button className="shrink-0" onClick={() => setConfirmingDelete(true)} variant="danger-subtle">
          <Trash2 aria-hidden="true" size={13} />
          Delete
        </Button>
      </Layout.Footer>

      <ConfirmDialog
        confirmLabel="Delete submission"
        description={deleteSubmissionDescription(sender, Boolean(attachment))}
        onConfirm={() => {
          setConfirmingDelete(false);
          void list.deleteRecords([record.id]);
        }}
        onOpenChange={setConfirmingDelete}
        open={confirmingDelete}
        title="Delete this submission?"
      />
    </Layout.Root>
  );
}

function Details({ children }: { children: ReactNode }) {
  return <dl className="m-0 grid grid-cols-[12rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-ui">{children}</dl>;
}

function Detail({ children, label }: { children: ReactNode; label: string }) {
  return (
    <>
      <dt className="text-cms-muted">{label}</dt>
      <dd className="m-0 min-w-0 break-words text-cms-text">{children}</dd>
    </>
  );
}

/** The file the sender attached: its name, opening it in a new tab or downloading it. */
function AttachmentChip({ url }: { url: string }) {
  const name = attachmentName(url);
  return (
    <a
      className={cn("inline-flex h-9 max-w-full items-center gap-2 rounded-cms border border-cms-line bg-cms-surface px-3 text-cms-text hover:border-cms-line-strong", focusRing)}
      download={name}
      href={url}
      rel="noreferrer"
      target="_blank"
    >
      <FileText aria-hidden="true" className="shrink-0 text-cms-muted" size={14} />
      <span className="min-w-0 truncate">{name}</span>
      <Download aria-hidden="true" className="shrink-0 text-cms-muted" size={14} />
      <span className="sr-only">(download)</span>
    </a>
  );
}
