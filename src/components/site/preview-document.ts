import type { ApiFetch } from "@three-acts/sdk/auth";
import type { PublishStatus } from "../../cms/types";

export type PreviewTarget = { collectionId: string; recordId: string };
export type PreviewRequest = { target?: PreviewTarget; path?: string };
export type PreviewItem = { path: string; label: string; kind: "page" | "cms"; publishStatus?: PublishStatus };
export type PreviewPage = { html: string; path: string; paths: string[]; pages?: PreviewItem[]; assetOrigin: string; mediaOrigin?: string };

// System routes (e.g. checkout) may have no editor record. Older renderers
// also returned paths alone. Never expose a raw route or infer a status.
const systemNames = new Map([
  ["/", "Home"], ["/blog", "Journal"], ["/faq", "FAQ"], ["/licenses", "Licences"],
  ["/account/password", "Reset password"], ["/checkout/complete", "Order confirmation"]
]);

function fallbackName(path: string) {
  const words = path.split("/").filter(Boolean).at(-1)?.replace(/[-_.~]+/g, " ").trim();
  return systemNames.get(path) ?? (words ? words[0].toUpperCase() + words.slice(1) : "Untitled page");
}

/** Paths are opaque option values. Display the same names as Pages and the record list. */
export function previewItems({ paths, pages }: Pick<PreviewPage, "paths" | "pages">): PreviewItem[] {
  const byPath = new Map(pages?.map(item => [item.path, item]));
  return paths.map((path): PreviewItem => byPath.get(path) ?? { path, label: fallbackName(path), kind: "page" })
    .sort((a, b) => Number(b.path === "/") - Number(a.path === "/") ||
      Number(a.kind === "cms") - Number(b.kind === "cms") || a.label.localeCompare(b.label));
}

type PreviewSession = {
  selectedId: string | null;
  collection?: { id: string };
  record: { id: string } | null;
  isDirty: boolean;
  isSaving: boolean;
  hasConflict: boolean;
  uploadingField: string | null;
};

/** Flush waits for uploads and any edits made during the save. Only trust the resulting server ID. */
export async function preparePreview(
  flush: () => Promise<boolean>, read: () => PreviewSession, targetRecord: boolean
): Promise<PreviewTarget | undefined> {
  if (!await flush()) throw new Error("Save the open record before previewing.");
  const current = read();
  if (current.isDirty || current.isSaving || current.hasConflict || current.uploadingField !== null) {
    throw new Error("The open record still has pending edits.");
  }
  if (!targetRecord || !current.selectedId) return;
  if (!current.collection || current.record?.id !== current.selectedId) throw new Error("The record is still loading.");
  return { collectionId: current.collection.id, recordId: current.record.id };
}

function validPath(path: unknown): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && !/[?#\\\s]/.test(path);
}

function safeOrigin(value: string, local = false) {
  const url = new URL(value);
  const loopback = local && url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !loopback) || url.origin !== value || !/^[a-z0-9.:/[\]-]+$/i.test(value)) {
    throw new Error("Invalid preview asset origin.");
  }
  return url.origin;
}

export async function requestPreview(apiFetch: ApiFetch, request: PreviewRequest, signal: AbortSignal): Promise<PreviewPage> {
  const page = await apiFetch<PreviewPage>("/cms/preview", {
    method: "POST",
    body: JSON.stringify(request),
    cache: "no-store",
    signal
  });
  if (!page || typeof page.html !== "string" || !page.html.trim() || !validPath(page.path) ||
      !Array.isArray(page.paths) || !page.paths.every(validPath) || !page.paths.includes(page.path) ||
      (request.path && page.path !== request.path)) {
    throw new Error("Invalid preview response.");
  }
  if (page.pages !== undefined) {
    const available = new Set(page.paths);
    if (!Array.isArray(page.pages) || !page.pages.every(item => item && available.delete(item.path) &&
      (item.kind === "page" || item.kind === "cms") && typeof item.label === "string" && item.label.trim() &&
      item.publishStatus && ["draft", "queued_to_publish", "published", "not_published"].includes(item.publishStatus))) {
      throw new Error("Invalid preview pages.");
    }
  }
  return page;
}

export function previewPolicy({ assetOrigin, mediaOrigin }: Pick<PreviewPage, "assetOrigin" | "mediaOrigin">) {
  const origin = safeOrigin(assetOrigin, true);
  const images = mediaOrigin ? origin + " " + safeOrigin(mediaOrigin) : origin;
  return [
    "default-src 'none'", "script-src 'none'", "frame-src 'none'", "object-src 'none'", "connect-src 'none'",
    "form-action 'none'", "base-uri " + origin, "style-src 'unsafe-inline'", "font-src data: " + origin,
    "img-src data: " + images
  ].join("; ");
}

/** Parse off-document. Only inert HTML and inline styles enter the opaque, sandboxed frame. */
export function previewDocument(page: PreviewPage): string {
  const policy = previewPolicy(page);
  const doc = document.implementation.createHTMLDocument("");
  // This document has no browsing context and is never attached or adopted.
  // Start inert before parsing and serialize only after active elements are gone.
  const root = doc.documentElement;
  root.setAttribute("inert", "");
  root.innerHTML = page.html;
  root.querySelectorAll("base,meta,script,noscript,link,iframe,frame,frameset,object,embed,template,portal,animate,animateMotion,animateTransform,set").forEach((node) => node.remove());
  for (const node of root.querySelectorAll("a,area")) {
    for (const attribute of ["href", "xlink:href", "ping", "download"]) node.removeAttribute(attribute);
  }
  for (const node of root.querySelectorAll("*")) {
    for (const name of node.getAttributeNames()) {
      if (/^(on|autofocus$|action$|formaction$)/i.test(name)) node.removeAttribute(name);
    }
  }
  // These must precede every element from the renderer, including inline CSS.
  const csp = doc.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content = policy;
  const referrer = doc.createElement("meta");
  referrer.name = "referrer";
  referrer.content = "no-referrer";
  const base = doc.createElement("base");
  base.href = page.assetOrigin + "/";
  const head = root.querySelector("head");
  if (!head || !root.querySelector("body")) throw new Error("The preview needs a complete page.");
  head.prepend(csp, referrer, base);
  return "<!doctype html>" + root.outerHTML;
}

export function previewProblem(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  switch (code) {
    case "preview_unconfigured":
      return { title: "Draft preview isn’t set up", detail: "Ask your site administrator to connect this website’s preview renderer." };
    case "preview_page_missing":
      return { title: "No preview for this page", detail: "Check the saved page address or preview the home page.", home: true };
    case "preview_busy":
      return { title: "Preview is busy", detail: "Another draft is being rendered. Try again in a moment." };
    case "timeout":
      return { title: "Preview took too long", detail: "Try again in a moment. Your saved draft is still available." };
    case "unauthorized":
    case "forbidden":
      return { title: "Preview access required", detail: "Check your sign-in and access to this site." };
    default:
      return { title: "Couldn’t load the draft preview", detail: "Try again or return to the editor to check your saved draft." };
  }
}
