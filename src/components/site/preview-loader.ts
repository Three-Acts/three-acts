import type { ApiFetch } from "@three-acts/sdk/auth";
import { requestPreview, type PreviewPage, type PreviewRequest } from "./preview-document";

export type PreviewSelection = PreviewRequest & { anchor?: string };

export function accessLost(error: unknown) {
  if (!error || typeof error !== "object") return false;
  if ("status" in error && (error.status === 401 || error.status === 403)) return true;
  return "code" in error && (error.code === "unauthorized" || error.code === "forbidden");
}

function busy(error: unknown) {
  return error && typeof error === "object" && "code" in error && error.code === "preview_busy" &&
    "status" in error && error.status === 429;
}

const delays = [400, 1000, 2000, 4000];

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

/**
 * A site has one renderer. Aborting a fetch does not release its server lock.
 * Finish an active build, discard obsolete results and render only the last
 * choice made meanwhile. Another tab's lock gets a short, bounded wait.
 */
export function previewLoader(
  apiFetch: ApiFetch,
  accept: (page: PreviewPage, selection: PreviewSelection) => void,
  fail: (error: unknown) => void
) {
  const controller = new AbortController();
  const { signal } = controller;
  let pending: PreviewSelection | undefined;

  async function drain() {
    // React StrictMode can immediately dispose the initial session.
    await Promise.resolve();
    let attempts = 0;
    while (pending && !signal.aborted) {
      const current: PreviewSelection = pending;
      const { target, path } = current;
      try {
        const page = await requestPreview(apiFetch, { target, path }, signal);
        if (signal.aborted) return;
        if (current !== pending) continue;
        accept(page, current);
      } catch (error) {
        if (signal.aborted) return;
        if (busy(error) && attempts < delays.length) {
          await pause(delays[attempts++], signal);
          continue;
        }
        if (current !== pending && !accessLost(error)) continue;
        fail(error);
      }
      pending = undefined;
    }
  }

  return {
    load(selection: PreviewSelection) {
      const idle = !pending;
      pending = { ...selection };
      if (idle) void drain();
    },
    stop() { controller.abort(); }
  };
}
