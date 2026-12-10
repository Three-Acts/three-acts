import { applyPersonAction, CmsError, type CmsRecord, type SitePerson, type SitePersonAction, type SitePersonActionResult } from "@three-acts/cms-schema";
import { hashPassword } from "@three-acts/auth/server";
import { findRecords, getRecord } from "../cms/service";
import { getAuthSecret } from "../auth/config";
import { getIdentityStore, type Identity } from "../auth/identity-store";
import { linkMatchesPassword, readAccountLink, signAccountLink, type AccountLinkPurpose } from "../auth/account-links";
import { escapeHtml, sendEmail } from "../email";
import { ApiError } from "../http";
import { currentSite, currentWorkspace, isHosted, requireWorkspace, siteKey, workspacesEnabled } from "../workspaces";

/**
 * A site's people are its shop accounts (`shop_identities`), shown with the
 * name and phone from the customer record each one signs in as. Editors can
 * disable, enable and delete accounts and send a reset or invite email; they
 * never see or set a password, and the link in those emails is never
 * returned to them.
 */

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function toSitePerson(identity: Identity, customer: CmsRecord | null): SitePerson {
  const status = identity.disabledAt ? "disabled" : !identity.passwordHash && !identity.lastSignedInAt ? "invited" : "active";
  const phone = text(customer?.values.phone);
  return {
    id: identity.id,
    name: text(customer?.values.name) || identity.email,
    email: identity.email,
    ...(phone ? { phone } : {}),
    status,
    // Only passwords exist today; Google and magic links would add their own methods.
    signInMethod: identity.passwordHash ? "password" : null,
    // Email addresses aren't verified yet.
    emailVerified: null,
    lastSignedInAt: identity.lastSignedInAt ?? null,
    source: identity.source ?? "signed_up",
    createdAt: identity.createdAt,
    customerId: identity.customerId
  };
}

async function customerFor(identity: Identity): Promise<CmsRecord | null> {
  try {
    return await getRecord("customers", identity.customerId);
  } catch (error) {
    if (error instanceof CmsError && error.code === "not_found") return null;
    throw error;
  }
}

async function requireIdentity(personId: string): Promise<Identity> {
  const identity = await getIdentityStore().findById(personId);
  if (!identity) throw new CmsError("not_found", "This person no longer has an account.");
  return identity;
}

export async function listPeople(): Promise<SitePerson[]> {
  const [identities, customers] = await Promise.all([getIdentityStore().list(), findRecords("customers", () => true)]);
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  return identities.map((identity) => toSitePerson(identity, byId.get(identity.customerId) ?? null));
}

export async function getPerson(personId: string): Promise<SitePerson> {
  const identity = await requireIdentity(personId);
  return toSitePerson(identity, await customerFor(identity));
}

/** Removes the account. The customer record, its orders and any submissions stay. */
export async function deletePerson(personId: string): Promise<void> {
  await getIdentityStore().delete(personId);
}

export async function personAction(personId: string, action: SitePersonAction): Promise<SitePersonActionResult> {
  const identity = await requireIdentity(personId);
  const person = toSitePerson(identity, await customerFor(identity));
  // Refuses actions that don't fit the account (e.g. resetting a disabled one).
  applyPersonAction(person, action);

  switch (action) {
    case "disable":
    case "enable": {
      const updated = await getIdentityStore().update(personId, { disabledAt: action === "disable" ? new Date().toISOString() : null });
      return { person: toSitePerson(updated, await customerFor(updated)) };
    }
    case "password-reset":
    case "invite": {
      const delivery = await sendAccountEmail(identity, person.name, action);
      return { person, delivery };
    }
  }
}

function siteName(): string {
  return currentSite()?.name ?? currentWorkspace()?.name ?? "the site";
}

export function accountEmailMessage(purpose: AccountLinkPurpose, site: string, url: string): { subject: string; text: string; html: string } {
  const reset = purpose === "password-reset";
  const subject = reset ? `Reset your ${site} password` : `Set up your ${site} account`;
  const lead = reset ? `Someone asked to reset the password for your ${site} account.` : `You have an account on ${site}. Choose a password to sign in.`;
  const action = reset ? "Choose a new password" : "Choose a password";
  const expiry = reset
    ? "The link works once and expires in an hour. If you didn't ask for this, you can ignore this email."
    : "The link works once and expires in 7 days. If you weren't expecting it, you can ignore this email.";
  return {
    subject,
    text: [lead, "", `${action}: ${url}`, "", expiry].join("\n"),
    html: [`<p>${escapeHtml(lead)}</p>`, `<p><a href="${escapeHtml(url)}">${action}</a></p>`, `<p>${escapeHtml(expiry)}</p>`].join("\n")
  };
}

/** The site page that takes the token and asks for a password. */
const ACCOUNT_PASSWORD_PATH = "/account/password";

async function sendAccountEmail(identity: Identity, name: string, purpose: AccountLinkPurpose): Promise<"email" | "none"> {
  const { token } = signAccountLink(identity, purpose, siteKey(), getAuthSecret());
  const origin = currentSite()?.siteUrl;
  const path = `${ACCOUNT_PASSWORD_PATH}?token=${encodeURIComponent(token)}`;

  if (!process.env.EMAIL_PROVIDER?.trim()) {
    // Nothing is sent; the link is never handed to the editor.
    if (!isHosted()) console.info(`[people] ${purpose} link for ${identity.email}: ${origin ?? ""}${path}`);
    return "none";
  }
  if (!origin) {
    throw new ApiError(409, "site_url_missing", `Add ${siteName()}'s address before emailing ${name}, so the link can open the site.`);
  }
  await sendEmail({ to: identity.email, ...accountEmailMessage(purpose, siteName(), `${origin}${path}`) });
  return "email";
}

/**
 * Sets a password from a reset or invite link. The link stops working once
 * used, once it expires, or when the account is disabled or deleted.
 */
export async function setPasswordFromLink(token: unknown, password: unknown): Promise<void> {
  if (workspacesEnabled()) requireWorkspace();
  const invalid = () => new ApiError(400, "invalid_link", "This link has expired or was already used. Ask for a new one.");
  if (typeof token !== "string" || !token) throw invalid();
  if (typeof password !== "string" || password.length < 8) throw new CmsError("validation", "password must be at least 8 characters.");

  const link = readAccountLink(token, siteKey(), getAuthSecret());
  if (!link) throw invalid();
  const identity = await getIdentityStore().findById(link.identityId);
  if (!identity || identity.disabledAt || !linkMatchesPassword(link.fingerprint, identity.passwordHash)) throw invalid();

  await getIdentityStore().setPassword(identity.email, await hashPassword(password));
}
