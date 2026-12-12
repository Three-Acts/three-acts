import { useEffect, useState, type ReactNode } from "react";
import { ArrowsClockwiseIcon, SpinnerGapIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useCmsConnection } from "../../cms/backend-context";
import { Button, IconButton, Select, Tooltip } from "../atoms";
import { previewDocument, previewProblem, requestPreview, type PreviewRequest, type PreviewTarget } from "./preview-document";
import type { PreviewWidth } from "./preview-widths";

type Frame = { document: string; path: string; paths: string[] };
type Result = { state: "loading" } | { state: "ready"; frame: Frame } | { state: "error"; problem: ReturnType<typeof previewProblem> };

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
        if (!signal.aborted) setResult({ state: "ready", frame: { document: mockPreviewDocument(siteName), path: "/", paths: [] } });
        return;
      }
      const page = await requestPreview(apiFetch, request, signal);
      if (!signal.aborted) setResult({ state: "ready", frame: { document: previewDocument(page), path: page.path, paths: page.paths } });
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
        onValueChange={(path) => loadPage({ target, path })}
        options={result.frame.paths.map((path) => ({ label: path, value: path }))}
        size="sm"
        value={result.frame.path}
      />
      <Tooltip content="Refresh preview">
        <IconButton aria-label="Refresh preview" onClick={() => loadPage(request)}>
          <ArrowsClockwiseIcon aria-hidden="true" size={13} />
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
