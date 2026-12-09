import { ApiError } from "../http";
import { isHosted } from "../workspaces";

export type InvitationEmail = {
  to: string;
  agencyName: string;
  inviterName: string;
  /** What the invitation opens, e.g. "Cedar House" or "the Three Acts Studio team". */
  joining: string;
  url: string;
  expiresAt: string;
  replyTo?: string;
};

/** `email`: the provider accepted it. `link`: no provider is configured, so the inviter copies the link. */
export type Delivery = "email" | "link";

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function invitationMessage(email: InvitationEmail): { subject: string; text: string; html: string } {
  const subject = `${email.inviterName} invited you to ${email.joining}`;
  const expires = formatDate(email.expiresAt);
  const text = [
    `${email.inviterName} invited you to ${email.joining} on ${email.agencyName}'s CMS.`,
    "",
    `Accept the invitation: ${email.url}`,
    "",
    `The link works once and expires on ${expires}. If you weren't expecting it, you can ignore this email.`
  ].join("\n");
  const html = [
    `<p>${escapeHtml(email.inviterName)} invited you to ${escapeHtml(email.joining)} on ${escapeHtml(email.agencyName)}'s CMS.</p>`,
    `<p><a href="${escapeHtml(email.url)}">Accept the invitation</a></p>`,
    `<p>The link works once and expires on ${escapeHtml(expires)}. If you weren't expecting it, you can ignore this email.</p>`
  ].join("\n");
  return { subject, text, html };
}

/**
 * Sends an invitation through `EMAIL_PROVIDER`. Only Resend is wired today
 * (`RESEND_API_KEY`, `EMAIL_FROM`). Without a provider, local development
 * logs the link and every environment returns `link`, so the CMS tells the
 * inviter to copy it instead.
 */
export async function sendInvitationEmail(email: InvitationEmail): Promise<Delivery> {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (!provider) {
    if (!isHosted()) console.info(`[agency] invitation for ${email.to}: ${email.url}`);
    return "link";
  }
  if (provider !== "resend") throw new ApiError(503, "email_unconfigured", `EMAIL_PROVIDER "${provider}" isn't supported. Use resend.`);

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new ApiError(503, "email_unconfigured", "Set RESEND_API_KEY and EMAIL_FROM to send invitations.");

  const message = invitationMessage(email);
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(email.replyTo ? { reply_to: email.replyTo } : {})
      }),
      signal: AbortSignal.timeout(10_000)
    });
  } catch (error) {
    throw new EmailDeliveryError(`Resend request failed: ${(error as Error).message}`);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new EmailDeliveryError(`Resend answered ${response.status}: ${detail.slice(0, 200)}`);
  }
  return "email";
}
