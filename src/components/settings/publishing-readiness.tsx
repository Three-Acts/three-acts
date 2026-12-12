import { useState, type RefObject } from "react";
import { ClockIcon, WarningIcon } from "@phosphor-icons/react";
import { expiredCheck } from "../../cms/deployment-checks";
import { normalizeDomainName } from "@three-acts/authoring/cms";
import type { PublishTarget, SiteDomain, SitePublishing } from "../../cms/types";
import { useSitePublishing } from "../../hooks/use-site-publishing";
import { verificationStep } from "../../lib/publishing-copy";
import { formatDateTime } from "../../lib/format";
import { Button } from "../atoms";

type AddressRef = RefObject<HTMLAnchorElement | null>;

/** A successful check can remove the button. Keep keyboard users at this destination. */
function restoreFocus(button: HTMLButtonElement, address: AddressRef) {
  requestAnimationFrame(() => {
    if (document.activeElement === document.body) (button.isConnected ? button : address.current)?.focus();
  });
}

export function BuildCheck({ target, addressRef }: { target: PublishTarget; addressRef: AddressRef }) {
  const { pendingCheck, running, checkStatus, checking } = useSitePublishing();
  const check = pendingCheck(target);
  if (!check || running) return null;
  const expired = expiredCheck(check);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-cms border border-cms-line-strong p-3 text-ui">
      <ClockIcon aria-hidden="true" className="text-cms-draft" size={15} />
      <div className="min-w-0 flex-1">
        <p className="m-0 font-medium text-cms-text">{expired ? "Status unknown. Check your host." : "Build unconfirmed"}</p>
        <p className="m-0 mt-0.5 wrap-anywhere text-cms-muted">{formatDateTime(check.triggeredAt)}{check.id && ` · ${check.id}`}</p>
      </div>
      <Button disabled={checking !== null} onClick={async (event) => {
        const button = event.currentTarget;
        await checkStatus(target);
        restoreFocus(button, addressRef);
      }}>
        {expired ? "Dismiss" : checking === target ? "Checking…" : "Check status"}
      </Button>
    </div>
  );
}

function missingAddress(info: SitePublishing) {
  const settings = info.domainSettings;
  if (!info.connected || info.domains.length || settings?.directory !== "agency" || !settings.siteUrl) return;
  try {
    const name = normalizeDomainName(settings.siteUrl);
    if (settings.siteUrl === "https://" + name) return name;
  } catch {
    // Local and provider addresses are separate from managed custom domains.
  }
}

export function ProductionReadiness({ info, addressRef, disabled, onSync, onRetire }: {
  info: SitePublishing;
  addressRef: AddressRef;
  disabled: boolean;
  onSync: (domain: SiteDomain) => void;
  onRetire?: (name: string) => void;
}) {
  const { refresh } = useSitePublishing();
  const [checking, setChecking] = useState(false);
  const primary = info.domains.find((domain) => domain.primary && !domain.redirectTo && domain.status === "valid");
  const settings = info.domainSettings;
  const origin = primary && "https://" + primary.name;
  const sync = settings && origin && settings.siteUrl !== origin;
  const missing = onRetire && missingAddress(info);
  const warning = [
    origin && verificationStep(settings, origin),
    settings?.canonicalOverride === null && "Set PUBLISH_CANONICAL_ORIGIN to a public HTTPS origin or remove the override.",
    info.rebuildCanonical && `Rebuild production to adopt ${info.rebuildCanonical}. Check Web’s VITE_SITE_URL first.`,
    sync && (settings.directory === "agency"
      ? "The workspace address hasn’t updated. Recheck DNS to sync it with the primary domain."
      : `Update this site’s address in CMS_WORKSPACES to ${origin}.`),
    missing && `The workspace still links to ${missing}. If you retired this domain, clear the old address or connect a new primary domain.`,
    settings?.syncFailed && !sync && !missing && "The workspace address couldn’t be updated. Verify a primary domain and check DNS again."
  ].filter(Boolean);
  if (!warning.length) return null;
  return (
    <div className="mt-3 flex items-start gap-2 rounded-cms border border-cms-line-strong p-3 text-ui">
      <WarningIcon aria-hidden="true" className="mt-0.5 shrink-0 text-cms-draft" size={15} />
      <div className="grid min-w-0 gap-2">
        <div className="grid gap-1.5 wrap-anywhere leading-5 text-cms-text" role="status">
          {warning.map((copy) => <p className="m-0" key={String(copy)}>{copy}</p>)}
        </div>
        <div className="flex flex-wrap gap-2">
          {sync && settings.directory === "agency" && primary &&
            <Button disabled={disabled || checking} onClick={() => onSync(primary)}>Check DNS and update address</Button>}
          {missing && onRetire && <Button disabled={disabled || checking} focusableWhenDisabled onClick={() => onRetire(missing)}>Clear retired address</Button>}
          <Button disabled={disabled || checking} onClick={async (event) => {
            const button = event.currentTarget;
            setChecking(true);
            await refresh(true);
            setChecking(false);
            restoreFocus(button, addressRef);
          }}>{checking ? "Checking…" : "Check again"}</Button>
        </div>
      </div>
    </div>
  );
}
