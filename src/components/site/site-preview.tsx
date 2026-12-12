import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowsClockwiseIcon, DatabaseIcon, FileIcon, SpinnerGapIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useCmsConnection } from "../../cms/backend-context";
import { Button, IconButton, Select, statusGlyphs, statusLabels, Tooltip, type SelectOption } from "../atoms";
import { previewDocument } from "./preview-frame";
import { previewItems, previewProblem, type PreviewChoice, type PreviewTarget } from "./preview-document";
import { accessLost, previewLoader, type PreviewSelection } from "./preview-loader";
import type { PreviewWidth } from "./preview-widths";

// Draw the side rules outside the viewport. A border would consume two CSS
// pixels and switch the site to the wrong layout at exact breakpoints.
const previewFrameClass = "h-full shrink-0 border-0 bg-cms-surface shadow-[-1px_0_0_var(--color-cms-line-strong),1px_0_0_var(--color-cms-line-strong)]";

type Result = { request: PreviewSelection; path?: string; items: PreviewChoice[] } & (
  { state: "loading" } |
  { state: "ready"; channel?: string; document: string } |
  { state: "error"; problem: ReturnType<typeof previewProblem> }
);

function pageOption({ path, label, kind, publishStatus, group, position }: PreviewChoice): SelectOption {
  const cms = kind === "cms";
  const Kind = cms ? DatabaseIcon : FileIcon;
  const Status = publishStatus && statusGlyphs[publishStatus];
  const statusLabel = publishStatus && statusLabels[publishStatus];
  const tone = publishStatus === "draft" ? "text-cms-draft" : publishStatus === "queued_to_publish" ? "text-cms-pending" : "text-cms-text";
  const labelClassName = cms ? "text-cms-connection" : tone;
  return {
    value: path,
    label,
    group,
    labelClassName,
    icon: <Kind aria-label={cms ? "CMS item" : "Page"} className={`shrink-0 ${labelClassName}`} role="img" size={14} />,
    trailing: (
      <>
        {position && <span className="shrink-0 self-center text-micro text-cms-muted">{position}</span>}
        {Status && (
          <span aria-label={statusLabel} className={`inline-flex shrink-0 self-center ${tone}`} role="img" title={statusLabel}>
            <Status aria-hidden="true" size={14} />
          </span>
        )}
      </>
    )
  };
}

type SitePreviewProps = {
  renderTopBar: (controls: ReactNode) => ReactNode;
  target?: PreviewTarget;
  width: PreviewWidth;
};

/** Reset before painting another site's toolbar, even during a pending request. */
export function SitePreview(props: SitePreviewProps) {
  const { backend, workspace, site } = useCmsConnection();
  const scope = [backend.name, workspace?.key, site?.slug, props.target?.collectionId, props.target?.recordId];
  return <PreviewSession key={JSON.stringify(scope)} {...props} />;
}

function PreviewSession({ renderTopBar, target, width }: SitePreviewProps) {
  const { apiFetch, backend, site } = useCmsConnection();
  const siteName = site?.name ?? "Site";
  const isMock = backend.name === "mock";
  const siteUrl = site?.siteUrl;
  const iframe = useRef<HTMLIFrameElement>(null);
  const picker = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLElement>(null);
  const loader = useRef<ReturnType<typeof previewLoader> | null>(null);
  const [initial] = useState({ target });
  const [mockAttempt, setMockAttempt] = useState(0);
  const [result, setResult] = useState<Result>({ state: "loading", request: initial, items: [] });

  useEffect(() => {
    if (isMock) {
      let active = true;
      void import("../../cms/mock-preview").then(({ mockPreviewDocument }) => {
        if (active) setResult({ state: "ready", document: mockPreviewDocument(siteName), request: initial, items: [] });
      }).catch(error => {
        if (active) setResult({ state: "error", problem: previewProblem(error), request: initial, items: [] });
      });
      return () => { active = false; };
    }
    const session = previewLoader(apiFetch, (page, request) => {
      const channel = crypto.randomUUID();
      setResult({
        state: "ready", channel, request, document: previewDocument(page, channel, siteUrl, request.anchor),
        path: page.path, items: previewItems(page)
      });
    }, error => {
      setResult(({ items, request, path }) => ({
        state: "error", problem: previewProblem(error), request,
        ...(accessLost(error) ? { items: [] } : { items, path })
      }));
    });
    loader.current = session;
    session.load(initial);
    return () => session.stop();
  }, [apiFetch, initial, isMock, mockAttempt, siteName, siteUrl]);

  const loadPage = useCallback((request: PreviewSelection, restoreFocus = false) => {
    if (restoreFocus) (picker.current ?? canvas.current)?.focus({ preventScroll: true });
    setResult(({ items, path }) => ({ state: "loading", request, path: request.path ?? path, items }));
    if (isMock) setMockAttempt(count => count + 1);
    else loader.current?.load(request);
  }, [isMock]);

  useEffect(() => {
    if (result.state !== "ready" || !result.channel) return;
    const { channel, items } = result;
    function navigate(event: MessageEvent) {
      if (!iframe.current || event.source !== iframe.current.contentWindow || event.origin !== "null") return;
      const link = event.data;
      if (link?.type !== "three-acts:preview-link" || link.channel !== channel ||
          !items.some(item => item.path === link.path) || typeof link.hash !== "string") return;
      loadPage({ target, path: link.path, anchor: link.hash }, true);
    }
    window.addEventListener("message", navigate);
    return () => window.removeEventListener("message", navigate);
  }, [result, target, loadPage]);

  const options = useMemo(() => result.items.map(pageOption), [result.items]);
  const selected = result.items.find(item => item.path === result.path);
  const name = selected ? [selected.label, selected.position].filter(Boolean).join(" · ") : "preview";
  const loading = result.state === "loading";
  const progress = loading ? `Loading ${name}…` : result.state === "ready" ? `Loaded ${name}` : "";

  const controls = isMock ? (
    <span className="text-cms-muted">Example wireframe</span>
  ) : selected ? (
    <>
      <Select
        ariaLabel="Preview page"
        className="min-w-0 flex-1"
        compactPopup
        onValueChange={(path) => loadPage({ target, path })}
        options={options}
        renderValue={loading ? option => (
          <span className="flex min-w-0 items-center gap-1.5" title={progress}>
            {option.icon}
            <span className="min-w-0 flex-1 truncate">Loading <span className={option.labelClassName}>{option.label}</span>…</span>
            {option.trailing}
          </span>
        ) : undefined}
        size="sm"
        triggerRef={picker}
        value={selected.path}
      />
      <Tooltip content="Refresh preview">
        <IconButton aria-label="Refresh preview" aria-disabled={loading} onClick={() => { if (!loading) loadPage(result.request); }}>
          {loading ? <SpinnerGapIcon aria-hidden="true" className="animate-spin" size={14} /> : <ArrowsClockwiseIcon aria-hidden="true" size={14} />}
        </IconButton>
      </Tooltip>
    </>
  ) : loading ? <span className="text-cms-muted">{progress}</span> : null;

  return (
    <>
      {renderTopBar(controls)}
      <span className="sr-only" role="status" aria-atomic="true">{progress}</span>
      <main aria-label="Site preview" aria-busy={loading} ref={canvas} tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 justify-center-safe overflow-auto bg-cms-bg">
        {result.state === "ready" ? (
          <iframe
            className={previewFrameClass}
            referrerPolicy="no-referrer"
            ref={iframe}
            sandbox={isMock ? "" : "allow-scripts"}
            srcDoc={result.document}
            style={{ width: width.width }}
            title={`${siteName} at ${width.width} px`}
          />
        ) : result.state === "loading" ? (
          <div aria-hidden="true" className={`grid place-items-center ${previewFrameClass}`} style={{ width: width.width }}>
            <SpinnerGapIcon className="animate-spin text-cms-muted" size={18} />
          </div>
        ) : (
          <section className="flex max-w-95 flex-col items-start gap-3 self-center p-4">
            <div role="alert">
              <h2 className="m-0 flex items-center gap-2 font-medium"><WarningCircleIcon aria-hidden="true" size={15} />{result.problem.title}</h2>
              <p className="m-0 mt-2 text-cms-muted">{result.problem.detail}</p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => loadPage(result.request, true)}>Retry</Button>
              {result.problem.home && result.request.path !== "/" ? <Button onClick={() => loadPage({ path: "/" }, true)}>Preview home page</Button> : null}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
