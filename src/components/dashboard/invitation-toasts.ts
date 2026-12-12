import { useLayoutEffect, useMemo, useRef } from "react";
import type { InvitationSent } from "@three-acts/authoring/agency";
import type { AgencyClient } from "../../cms/agency-client";
import { copyText } from "../../lib/copy-text";
import { useActionToasts } from "./action-toasts";

/**
 * The toasts after sending or resending an invitation. With email set up they
 * confirm it went. Manual delivery rechecks the link at the time of copying.
 */
export function useInvitationToasts(agency: AgencyClient, canInvite: boolean) {
  const { toast, settled, failed } = useActionToasts(String(canInvite));
  const accessible = useRef(canInvite);
  const links = useRef(new Map<string, string>());
  useLayoutEffect(() => {
    accessible.current = canInvite;
    const shown = links.current;
    return () => {
      accessible.current = false;
      for (const toastId of shown.values()) toast.dismiss(toastId);
      shown.clear();
    };
  }, [canInvite, toast]);

  return useMemo(() => {
    function dismissLink(id: string) {
      const previous = links.current.get(id);
      if (previous) toast.dismiss(previous);
      links.current.delete(id);
    }

    async function copyLink({ id, email }: { id: string; email: string }) {
      if (!accessible.current) return;
      const title = "The invitation link couldn’t be copied";
      try {
        const link = await agency.invitationLink(id);
        if (!accessible.current) return;
        settled(title);
        dismissLink(id);
        if (await copyText(link)) toast.push({ tone: "success", title: "Invitation link copied", description: `Only ${email} can use it.`, duration: 4000 });
        else if (accessible.current) links.current.set(id, toast.push({ tone: "error", emphasis: "tinted", title, description: `Select and copy it: ${link}` }));
      } catch (error) {
        dismissLink(id);
        failed(title, error, () => void copyLink({ id, email }));
      }
    }

    function linkReady(id: string, email: string, title: string, description: string) {
      if (!accessible.current) return;
      dismissLink(id);
      links.current.set(id, toast.push({ tone: "success", title, description, actions: [{ label: "Copy link", onClick: () => void copyLink({ id, email }) }] }));
    }

    /** A new invitation: emailed, or ready to copy. */
    function sent(email: string, result: InvitationSent, emailed: { title: string; description?: string }) {
      if (result.delivery === "link" && result.link) {
        linkReady(result.invitationId, email, `Invitation ready for ${email}`, "Email isn’t set up yet, so copy the link and send it to them yourself.");
      } else {
        toast.push({ tone: "success", ...emailed, duration: 6000 });
      }
    }

    /** A resent invitation: the old link stops working either way. */
    function resent(email: string, result: InvitationSent) {
      if (result.delivery === "link" && result.link) {
        linkReady(result.invitationId, email, "Invitation link refreshed", `The old link stops working. Copy the new one and send it to ${email}.`);
      } else {
        toast.push({ tone: "success", title: `Invitation resent to ${email}`, duration: 5000 });
      }
    }

    return { copyLink, dismissLink, sent, resent };
  }, [agency, failed, settled, toast]);
}
