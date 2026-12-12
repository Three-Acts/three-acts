import { useEffect, useRef, useState } from "react";
import { DownloadIcon, FilePdfIcon } from "@phosphor-icons/react";
import { ApiRequestError } from "@three-acts/sdk";
import { formsApiPaths, type InquiryBriefDownload } from "@three-acts/sdk/forms";
import { useCmsConnection } from "../../cms/backend-context";
import { savePrivateDownload } from "../../cms/private-media-client";
import { Button } from "../atoms/button";

/** The inbox only receives the name. Each download requires fresh permission. */
export function BriefDownload({ recordId, name, onDenied }: { recordId: string; name: string; onDenied: () => void }) {
  const { apiFetch } = useCmsConnection();
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => pending.current?.abort(), [apiFetch, recordId]);

  async function download() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const file = await apiFetch<InquiryBriefDownload>(formsApiPaths.brief(recordId), { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (file.name !== name) throw new Error("Brief changed.");
      savePrivateDownload({ mode: "inline", name, data: file.data });
    } catch (cause) {
      if (controller.signal.aborted) return;
      const status = cause instanceof ApiRequestError ? cause.status : undefined;
      if (status === 401 || status === 403) {
        setError("You no longer have access to this brief.");
        onDenied();
      } else if (status === 404) setError("This brief is no longer available.");
      else setError("Download failed. Select the file to try again.");
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0">
      <Button
        aria-busy={busy}
        aria-disabled={busy}
        className="h-auto min-h-control max-w-full py-1.5"
        onClick={() => void download()}
        size="md"
        title={name}
      >
        <FilePdfIcon aria-hidden="true" className="shrink-0 text-cms-muted" size={14} />
        <span className="sr-only">{busy ? "Downloading" : "Download"} private PDF </span>
        <span className="min-w-0 text-left leading-snug wrap-anywhere">{name}</span>
        <DownloadIcon aria-hidden="true" className="shrink-0 text-cms-muted" size={14} />
      </Button>
      <p className="m-0 mt-1 text-ui text-cms-subtle" role="status">
        {busy ? "Downloading…" : "Private PDF · Excluded from form backups"}
      </p>
      {error && <p className="m-0 mt-1 text-ui text-cms-danger" role="alert">{error}</p>}
    </div>
  );
}
