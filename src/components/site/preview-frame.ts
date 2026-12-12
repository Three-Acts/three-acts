import bridge from "./preview-bridge.js?raw";
import { displayLocale } from "@three-acts/sdk/content";
import { previewPolicy, type PreviewPage } from "./preview-document";

function websiteUrl(page: PreviewPage, siteUrl?: string) {
  if (siteUrl) {
    try {
      const site = new URL(siteUrl);
      if (site.protocol === "https:" || site.protocol === "http:") return new URL(page.path, site.origin).href;
    } catch { /* A website can be previewed before a domain is assigned. */ }
  }
  return new URL(page.path, page.assetOrigin).href;
}

/** Parse off-document. Only the opaque sandbox executes the bridge and the site's compiled modules. */
export function previewDocument(page: PreviewPage, channel: string, siteUrl?: string, anchor?: string): string {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const policy = previewPolicy(page, nonce);
  // Parse a whole inert document. Assigning innerHTML drops the html tag,
  // losing both the page language and the site's distinct formatting locale.
  const doc = new DOMParser().parseFromString(page.html, "text/html");
  const root = doc.documentElement;
  const language = displayLocale(root.getAttribute("lang") ?? undefined);
  const siteLocale = displayLocale(root.getAttribute("data-site-locale") ?? undefined);
  for (const name of root.getAttributeNames()) root.removeAttribute(name);
  if (language) root.setAttribute("lang", language);
  if (siteLocale) root.setAttribute("data-site-locale", siteLocale);
  const head = root.querySelector("head");
  if (!head || !root.querySelector("body")) throw new Error("The preview needs a complete page.");

  function moduleName(path: string | null) {
    if (!path || !page.runtime || !Object.hasOwn(page.runtime.modules, path)) return;
    return "acts-preview:" + path.slice("/_astro/".length);
  }

  const entries = new Set<string>();
  for (const script of root.querySelectorAll('script[type="module"][src]')) {
    const entry = moduleName(script.getAttribute("src"));
    if (entry) entries.add(entry);
  }
  root.querySelectorAll("base,meta,script,noscript,link,iframe,frame,frameset,object,embed,template,portal,animate,animateMotion,animateTransform,set").forEach((node) => node.remove());
  for (const node of root.querySelectorAll("*")) {
    for (const name of node.getAttributeNames()) {
      if (/^(on|autofocus$|action$|formaction$|nonce$|target$|ping$|download$|data-preview-link$|before-hydration-url$)/i.test(name)) node.removeAttribute(name);
    }
  }
  for (const link of root.querySelectorAll("a,area")) {
    const href = link.getAttribute("href") ?? link.getAttribute("xlink:href");
    link.removeAttribute("xlink:href");
    if (href !== null) {
      link.setAttribute("data-preview-link", href);
      link.setAttribute("href", "#");
    }
  }
  for (const island of root.querySelectorAll("astro-island")) {
    const component = moduleName(island.getAttribute("component-url"));
    const renderer = moduleName(island.getAttribute("renderer-url"));
    if (!component || !renderer) {
      island.replaceWith(...island.childNodes);
      continue;
    }
    island.setAttribute("component-url", component);
    island.setAttribute("renderer-url", renderer);
  }

  // Policy and navigation handlers must precede all website markup.
  const csp = doc.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content = policy;
  const referrer = doc.createElement("meta");
  referrer.name = "referrer";
  referrer.content = "no-referrer";
  const base = doc.createElement("base");
  base.href = page.assetOrigin + "/";
  const bootstrap = doc.createElement("script");
  bootstrap.setAttribute("nonce", nonce);
  bootstrap.dataset.preview = JSON.stringify({
    channel, editorOrigin: window.location.origin, current: websiteUrl(page, siteUrl), anchor, paths: page.paths, runtime: page.runtime
  });
  bootstrap.textContent = bridge;
  head.prepend(csp, referrer, base, bootstrap);
  // Parser-inserted modules defer until the body exists, just like a normal page.
  for (const entry of entries) {
    const script = doc.createElement("script");
    script.type = "module";
    script.setAttribute("nonce", nonce);
    script.textContent = "import " + JSON.stringify(entry);
    head.append(script);
  }
  return "<!doctype html>" + root.outerHTML;
}
