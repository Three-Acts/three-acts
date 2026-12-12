import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CalendarDotsIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import { useCmsBackend } from "../../cms/backend-context";
import { describeCmsError } from "../../cms/errors";
import { isCmsError, type CmsPublishingAdapter, type LocalReleaseStatus, type LocalReleaseZone } from "../../cms/types";
import { BareIconButton, Button, FormField, Input, PopoverFooter, PopoverHeader, PopoverPopup, ScrollArea, Select, useToast } from "../atoms";
import { releaseNotice, savedReleaseQueue } from "./local-release";

export type LocalReviewActions = { flush: () => Promise<unknown>; onPublished: () => void };
type Props = LocalReviewActions & {
  request: NonNullable<CmsPublishingAdapter["localRelease"]>;
  open: boolean;
  onClose: () => void;
};
const marker = "three-acts:local-schedule:pending";
const lost = "The local API restarted. Its schedule and content were reset. Review the saved queue again.";
const zones = [{ value: "Africa/Johannesburg", label: "Johannesburg (UTC+2)" }, { value: "UTC", label: "UTC" }];

function downloadBuild(artifact: string, revision: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([artifact], { type: "application/json" }));
  link.download = `release-${revision}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Mounted even with the panel closed, so a pending launch can notify the editor. */
export function LocalPublishReview({ request, open, onClose, flush, onPublished }: Props) {
  const { data } = useCmsBackend();
  const toast = useToast();
  const [status, setStatus] = useState<LocalReleaseStatus>();
  const release = status?.release;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [canCheck, setCanCheck] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [reset, setReset] = useState(false);
  const [localTime, setLocalTime] = useState("");
  const [zone, setZone] = useState<LocalReleaseZone>("Africa/Johannesburg");
  const [confirm, setConfirm] = useState<"cancel" | Awaited<ReturnType<typeof savedReleaseQueue>>>();
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setConfirm(undefined);
  }
  const current = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const scheduled = release?.status === "scheduled";
  const staged = release?.status === "staged";
  const warning = release && ["stale", "build_failed", "denied"].includes(release.status);

  function accept(next: LocalReleaseStatus) {
    const result = next.release;
    let pending = scheduled;
    try {
      const previous = sessionStorage.getItem(marker);
      pending ||= previous === next.instance;
      if (previous && previous !== next.instance) setReset(true);
      if (result?.status === "scheduled") sessionStorage.setItem(marker, next.instance);
      else sessionStorage.removeItem(marker);
    } catch { /* Private browsing can disable storage. Status remains on the server. */ }
    if (!open && pending && result && result.status !== "scheduled" && result.status !== "cancelled") {
      if (["stale", "build_failed", "denied"].includes(result.status)) {
        toast.push({ tone: "error", title: "Check the local release", description: releaseNotice(result), duration: 10000 });
      } else if (result.publishedAt) {
        toast.push({ tone: "success", title: releaseNotice(result), duration: 5000 });
      }
    }
    if (pending && result?.publishedAt && release?.publishedAt !== result.publishedAt) onPublished();
    if (release?.status !== result?.status || release?.revision !== result?.revision) setConfirm(undefined);
    setStatus(next);
  }

  const received = useEffectEvent(accept);
  useEffect(() => {
    let stopped = false;
    let checking = false;
    const unavailable = "The release status is unavailable. Check again before taking action.";
    function check() {
      if (current.current || checking) return;
      checking = true;
      const id = ++generation.current;
      void request().then((next) => {
        if (stopped || generation.current !== id) return;
        setError((message) => message === unavailable ? "" : message);
        received(next);
      }, () => {
        if (!stopped && generation.current === id) {
          setError(unavailable);
          setCanCheck(true);
        }
      }).finally(() => { checking = false; });
    }
    check();
    const timer = scheduled ? window.setInterval(check, 5000) : undefined;
    return () => { stopped = true; window.clearInterval(timer); };
  }, [request, open, scheduled]);
  useEffect(() => () => current.current?.abort(), []);

  async function run(action: (signal: AbortSignal) => Promise<LocalReleaseStatus | undefined>) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    generation.current++;
    setBusy(true);
    setError("");
    setCanCheck(false);
    setEmpty(false);
    try {
      const next = await action(controller.signal);
      if (controller.signal.aborted) return;
      if (next) accept(next);
      if (next?.artifact && next.release) downloadBuild(next.artifact, next.release.revision);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(isCmsError(cause) && cause.code === "conflict" ? cause.message : describeCmsError(cause));
      setCanCheck(isCmsError(cause) && ["conflict", "unavailable", "unknown"].includes(cause.code));
    } finally {
      current.current = null;
      setBusy(false);
      if (!controller.signal.aborted) heading.current?.focus();
    }
  }

  function review(manual: boolean) {
    void run(async (signal) => {
      const queue = await savedReleaseQueue(data, flush, signal);
      setReset(false);
      if (!queue.length) {
        setEmpty(true);
        return;
      }
      if (manual) {
        setConfirm(queue);
        return;
      }
      return request({ action: "stage", reviewed: queue.map(({ version }) => version) });
    });
  }

  function publishNow() {
    if (!Array.isArray(confirm)) return;
    void run(async (signal) => {
      const fresh = await request();
      signal.throwIfAborted();
      if (fresh.instance !== status?.instance || fresh.release?.revision !== release?.revision || fresh.release?.status !== release?.status) {
        setConfirm(undefined);
        throw new Error("The schedule changed. Check its status before publishing.");
      }
      const { published } = await data.publishQueued(undefined, confirm.map(({ version }) => version));
      setConfirm(undefined);
      if (!scheduled) onPublished();
      toast.push({ tone: "success", title: `Published ${published} ${published === 1 ? "item" : "items"} locally.`, duration: 5000 });
      return request();
    });
  }

  const revision = release?.revision ?? "";
  const manual = Array.isArray(confirm);
  const titles = manual ? confirm.map(({ title }) => title) : release?.titles;
  const notice = release ? releaseNotice(release) : status ? "Review the saved queue to choose a launch time." : "Checking for a local release…";

  return (
    <PopoverPopup className="max-h-[min(34rem,var(--available-height))] w-96" collisionPadding={8} sideOffset={8}>
      <PopoverHeader title="Publish locally" end={<BareIconButton aria-label="Close publication options" onClick={onClose}><XIcon aria-hidden="true" size={14} /></BareIconButton>} />
      <ScrollArea className="flex min-h-0 flex-1 flex-col overflow-hidden" viewportClassName="min-h-0 h-auto flex-1">
        <section className="grid gap-3 p-3">
          <div className="grid gap-1">
            <h3 ref={heading} tabIndex={-1} className="m-0 flex items-center gap-1.5 text-ui font-medium outline-none">
              <CalendarDotsIcon size={15} aria-hidden="true" />{manual ? "Publish the current queue now?" : "Local release pilot"}
            </h3>
            <p className="m-0 text-cms-muted">Keep the local API running. Restarting clears the schedule and content. This does not deploy a website.</p>
          </div>
          {reset && <p role="alert" className="m-0 text-cms-danger">{lost}</p>}
          <div className="grid gap-1.5">
            {empty && <p role="status" className="m-0 text-cms-muted">No queued changes. Queue an item before reviewing.</p>}
            {(!manual || scheduled) && ((!reset && !empty) || release) && <p className={warning ? "m-0 text-cms-danger" : "m-0 font-medium"} role={warning ? "alert" : "status"}>{notice}</p>}
            {manual && scheduled && <p className="m-0 text-cms-danger">Publishing now clears this scheduled release and includes later queued changes.</p>}
            {titles && <>
              <span className="text-cms-muted">{titles.length} {titles.length === 1 ? "item" : "items"}{!manual && ` · Revision ${revision.slice(0, 8)}`}</span>
              <ScrollArea viewportClassName="max-h-24" viewportProps={{ "aria-label": "Release items" }}>
                <ul className="m-0 grid gap-1 pl-4 pr-2">{titles.map((title, i) => <li className="wrap-anywhere" key={i}>{title}</li>)}</ul>
              </ScrollArea>
            </>}
          </div>
          {release && staged && !confirm && <>
            <FormField className="mb-0" label="Release date and time">
              <Input type="datetime-local" value={localTime} disabled={busy} onChange={(event) => setLocalTime(event.target.value)} />
            </FormField>
            <FormField className="mb-0" label="Time zone">
              <Select disabled={busy} value={zone} options={zones} onValueChange={(value) => setZone(value === "UTC" ? "UTC" : "Africa/Johannesburg")} />
            </FormField>
          </>}
          {(staged || scheduled) && !confirm && <p className="m-0 text-cms-muted">Only this revision will publish. Later queue additions stay queued. Editing a reviewed item stops the release.</p>}
          {confirm === "cancel" && <p className="m-0 font-medium">Cancel the release and keep these items queued?</p>}
          {error && <div className="flex items-start gap-2 text-cms-danger" role="alert">
            <WarningCircleIcon className="shrink-0" size={14} aria-hidden="true" /><span className="flex-1">{error}</span>
            {canCheck && <Button disabled={busy} onClick={() => void run(() => request())}>Check status</Button>}
          </div>}
          {!confirm && release && <div className="flex flex-wrap gap-1.5">
            {release.status === "built" && <Button disabled={busy} onClick={() => void run(() => request({ action: "download", revision }))}>Download JSON</Button>}
            {(staged || scheduled) && <Button disabled={busy} onClick={() => void run(() => request({ action: "download", revision }))}>Download staged JSON</Button>}
            {release.status === "build_failed" && <Button disabled={busy} onClick={() => void run(() => request({ action: "rebuild", revision }))}>Retry JSON build</Button>}
            {scheduled && <Button disabled={busy} onClick={() => setConfirm("cancel")}>Cancel release</Button>}
            {staged && <Button disabled={busy} onClick={() => review(false)}>Refresh review</Button>}
          </div>}
        </section>
      </ScrollArea>
      <PopoverFooter end={confirm ? <>
        <Button disabled={busy} onClick={() => setConfirm(undefined)}>Back</Button>
        {manual ? <Button disabled={busy} variant="primary" onClick={publishNow}>Publish now</Button>
          : <Button disabled={busy} variant="danger" onClick={() => void run(() => request({ action: "cancel", revision }))}>Confirm cancellation</Button>}
      </> : <>
        <Button disabled={busy || !status} onClick={() => review(true)}>Publish manually</Button>
        {staged ? <Button disabled={busy || !localTime} variant="primary" onClick={() => void run(() => request({ action: "schedule", revision, localTime, zone }))}>Schedule release</Button>
          : scheduled ? <Button onClick={onClose}>Close</Button>
          : <Button disabled={busy || !status} variant="primary" onClick={() => review(false)}>{release ? "Review again" : "Review queue"}</Button>}
      </>} />
    </PopoverPopup>
  );
}
