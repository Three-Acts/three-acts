import { useEffect, useState, type ReactNode } from "react";
import { ArrowsClockwiseIcon, DatabaseIcon, FileIcon, SpinnerGapIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useCmsConnection } from "../../cms/backend-context";
import { Button, IconButton, Select, statusGlyphs, statusLabels, Tooltip, type SelectOption } from "../atoms";
import { previewDocument, previewItems, previewProblem, requestPreview, type PreviewItem, type PreviewRequest, type PreviewTarget } from "./preview-document";
import type { PreviewWidth } from "./preview-widths";

type Frame = { document: string; path: string; items: PreviewItem[] };
type Result = { state: "loading" } | { state: "ready"; frame: Frame } | { state: "error"; problem: ReturnType<typeof previewProblem> };

function pageOption({ path, label, kind, publishStatus }: PreviewItem): SelectOption {
  const cms = kind === "cms";
  const Kind = cms ? DatabaseIcon : FileIcon;
  const Status = publishStatus && statusGlyphs[publishStatus];
  const statusLabel = publishStatus && statusLabels[publishStatus];
  const tone = publishStatus === "draft" ? "text-cms-draft" : publishStatus === "queued_to_publish" ? "text-cms-pending" : "text-cms-text";
  const labelClassName = cms ? "text-cms-connection" : tone;
  return {
    value: path,
    label,
    labelClassName,
    icon: <Kind aria-label={cms ? "CMS item" : "Page"} className={`shrink-0 ${labelClassName}`} role="img" size={14} />,
    trailing: Status && (
      <span aria-label={statusLabel} className={`inline-flex shrink-0 self-center ${tone}`} role="img" title={statusLabel}>
        <Status aria-hidden="true" size={14} />
      </span>
    )
  };
}

/** Width changes resize the existing frame. A page change or refresh requests a fresh saved draft. */
export function SitePreview({ renderTopBar, target, width }: {
  renderTopBar: (controls: ReactNode) => ReactNode;
  target?: PreviewTarget;
  width: PreviewWidth;
}) {
  const { apiFetch, backend, site } = useCmsConnection();
  const siteName = site?.name ?? "Site";
  const isMock = backend.name === "mock";
  const [request, setRequest] = useState<PreviewRequest>(() => ({ target }));
  const [result, setResult] = useState<Result>({ state: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      // StrictMode can immediately unmount the first effect. Don’t start two builds.
      await Promise.resolve();
      if (signal.aborted) return;
      if (isMock) {
        const { mockPreviewDocument } = await import("../../cms/mock-preview");
        if (!signal.aborted) setResult({ state: "ready", frame: { document: mockPreviewDocument(siteName), path: "/", items: [] } });
        return;
      }
      const page = await requestPreview(apiFetch, request, signal);
      if (!signal.aborted) setResult({ state: "ready", frame: { document: previewDocument(page), path: page.path, items: previewItems(page) } });
    }
    void load().catch((error: unknown) => {
      if (!signal.aborted) setResult({ state: "error", problem: previewProblem(error) });
    });
    return () => controller.abort();
  }, [apiFetch, isMock, request, siteName]);

  function loadPage(next: PreviewRequest) {
    setResult({ state: "loading" });
    setRequest({ ...next });
  }

  const controls = isMock ? (
    <span className="text-cms-muted">Example wireframe</span>
  ) : result.state === "ready" ? (
    <>
      <Select
        ariaLabel="Preview page"
        className="min-w-0 flex-1"
        compactPopup
        onValueChange={(path) => loadPage({ target, path })}
        options={result.frame.items.map(pageOption)}
        size="sm"
        value={result.frame.path}
      />
      <Tooltip content="Refresh preview">
        <IconButton aria-label="Refresh preview" onClick={() => loadPage(request)}>
          <ArrowsClockwiseIcon aria-hidden="true" size={14} />
        </IconButton>
      </Tooltip>
    </>
  ) : null;

  return (
    <>
      {renderTopBar(controls)}
      <main aria-label="Site preview" className="flex min-h-0 min-w-0 flex-1 justify-center-safe overflow-auto bg-cms-bg">
        {result.state === "ready" ? (
          <iframe
            className="h-full shrink-0 border-x border-cms-line-strong bg-cms-surface"
            referrerPolicy="no-referrer"
            sandbox=""
            srcDoc={result.frame.document}
            style={{ width: width.width }}
            title={`${siteName} at ${width.width} px`}
          />
        ) : result.state === "loading" ? (
          <p className="m-0 flex items-center gap-2 self-center text-cms-muted" role="status">
            <SpinnerGapIcon aria-hidden="true" className="animate-spin" size={14} />
            {isMock ? "Loading example…" : "Rendering saved drafts…"}
          </p>
        ) : (
          <section className="flex max-w-95 flex-col items-start gap-3 self-center p-4">
            <div role="alert">
              <h2 className="m-0 flex items-center gap-2 font-medium"><WarningCircleIcon aria-hidden="true" size={15} />{result.problem.title}</h2>
              <p className="m-0 mt-2 text-cms-muted">{result.problem.detail}</p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => loadPage(request)}>Try again</Button>
              {result.problem.home && request.path !== "/" ? <Button onClick={() => loadPage({ path: "/" })}>Preview home page</Button> : null}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
