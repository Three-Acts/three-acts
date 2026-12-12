import type { Ref } from "react";
import { ArrowsClockwiseIcon, CopyIcon, TrashIcon } from "@phosphor-icons/react";
import type { InvitationView } from "@three-acts/authoring/agency";
import { emailInitials } from "../../lib/format";
import { CardMenu } from "./card-menu";
import { MemberRow } from "./member-table";
import { relativeTime } from "./notification-text";
import { roleLabel } from "./team-text";

type InvitationRowProps = {
  invitation: InvitationView;
  detail: string;
  onCopy: (invitation: InvitationView) => void;
  onResend: (invitation: InvitationView) => void;
  onRevoke: (invitation: InvitationView) => void;
  triggerRef: Ref<HTMLButtonElement>;
};

function explanation(invitation: InvitationView): string {
  if (invitation.blocked === "domain_not_allowed") return "This address no longer qualifies.";
  if (invitation.blocked === "domain_reserved") return invitation.canResend
    ? "Resend as an agency teammate to renew this link."
    : "Ask the agency team to invite this address.";
  if (invitation.blocked === "sender_unavailable") return "The sender can no longer invite people.";
  if (invitation.canResend === false) return "Only the agency team can resend this invitation.";
  return invitation.invitedBy ? `Invited by ${invitation.invitedBy.name} · ${relativeTime(invitation.sentAt)}` : `Invited ${relativeTime(invitation.sentAt).toLowerCase()}`;
}

/** The viewer may be able to share an existing link without being allowed
 * to issue a replacement, or may be able to renew an unusable link. */
export function InvitationRow({ invitation, detail, onCopy, onResend, onRevoke, triggerRef }: InvitationRowProps) {
  const canCopy = !invitation.blocked && !invitation.expired;
  const canResend = invitation.canResend !== false;
  return (
    <MemberRow
      actions={(
        <CardMenu
          items={[
            ...(canResend ? [{ label: "Resend invitation", icon: <ArrowsClockwiseIcon aria-hidden="true" size={13} />, onSelect: () => onResend(invitation) }] : []),
            ...(canCopy ? [{ label: "Copy invitation link", icon: <CopyIcon aria-hidden="true" size={13} />, onSelect: () => onCopy(invitation) }] : []),
            { label: "Revoke invitation…", icon: <TrashIcon aria-hidden="true" size={13} />, danger: true, onSelect: () => onRevoke(invitation) }
          ]}
          label={`Invitation to ${invitation.email} actions`}
          triggerRef={triggerRef}
        />
      )}
      avatar={emailInitials(invitation.email)}
      detail={detail}
      name={invitation.email}
      role={roleLabel(invitation.role)}
      secondary={explanation(invitation)}
      status={invitation.blocked ? { tone: "attention", label: "Blocked" }
        : invitation.expired ? { tone: "attention", label: "Expired" } : { tone: "pending", label: "Invited" }}
    />
  );
}
