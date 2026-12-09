import { invalid } from "./errors";

export const SLUG_MAX = 48;
export const NAME_MAX = 80;
const slugFormat = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Deliberately loose: one @, something on each side, a dot in the domain.
const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const domainFormat = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
/** Reserved for the single-site legacy mode and never usable as a client workspace. */
export const RESERVED_WORKSPACE_KEYS = new Set(["default"]);

export function isSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= SLUG_MAX && slugFormat.test(value);
}

/** "Cedar House & Co." -> "cedar-house-co". Empty when nothing usable remains. */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isEmail(value: string): boolean {
  return emailFormat.test(value) && value.length <= 254;
}

export function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1);
}

export function requireName(field: string, value: unknown, label: string): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) throw invalid(field, `Enter a ${label}.`, "required");
  if (name.length > NAME_MAX) throw invalid(field, `Use ${NAME_MAX} characters or fewer.`);
  return name;
}

export function requireSlug(field: string, value: unknown): string {
  const slug = typeof value === "string" ? value.trim() : "";
  if (!slug) throw invalid(field, "Enter an address.", "required");
  if (!isSlug(slug)) {
    throw invalid(field, `Use lowercase letters, numbers and single hyphens, up to ${SLUG_MAX} characters.`);
  }
  return slug;
}

export function requireEmail(field: string, value: unknown): string {
  const email = typeof value === "string" ? normalizeEmail(value) : "";
  if (!email) throw invalid(field, "Enter an email address.", "required");
  if (!isEmail(email)) throw invalid(field, "Enter a full email address, like name@studio.com.");
  return email;
}

export function normalizeDomains(field: string, values: unknown): string[] {
  if (!Array.isArray(values)) throw invalid(field, "Enter domains like studio.com.");
  const domains = new Set<string>();
  for (const value of values) {
    const domain = typeof value === "string" ? value.trim().toLowerCase().replace(/^@/, "") : "";
    if (!domainFormat.test(domain)) throw invalid(field, `“${String(value)}” isn’t a domain. Enter domains like studio.com.`);
    domains.add(domain);
  }
  return [...domains];
}

/**
 * A public website origin: `https://host[:port]` with nothing after it.
 * Loopback `http://` is accepted only when `allowLocalHttp` is set (local development).
 */
export function requireWebsiteOrigin(field: string, value: unknown, allowLocalHttp: boolean): string | undefined {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || raw === "https://") return undefined;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw invalid(field, "Enter a full address that starts with https://.");
  }
  const loopback = url.hostname === "localhost" || url.hostname === "[::1]" || /^127(?:\.\d{1,3}){3}$/.test(url.hostname);
  const allowed = url.protocol === "https:" || (allowLocalHttp && url.protocol === "http:" && loopback);
  if (!allowed || url.username || url.password) throw invalid(field, "Enter a full address that starts with https://.");
  if ((url.pathname !== "/" && url.pathname !== "") || url.search || url.hash) {
    throw invalid(field, "Enter the site’s address without a path, like https://www.example.com.");
  }
  return url.origin;
}

export const LOGO_URL_MAX = 2048;

/** A logo the CMS uploaded: an https address or a path on the API. Never `javascript:` or `data:`. */
export function requireLogoUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > LOGO_URL_MAX || !(/^https:\/\/[^\s]+$/.test(value) || /^\/(?!\/)[^\s]*$/.test(value))) {
    throw invalid("logoUrl", "Upload a PNG or SVG logo.");
  }
  return value;
}
