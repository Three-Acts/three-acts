import type { CmsDataAdapter, LocalRelease, LocalReleaseZone } from "../../cms/types";
import { loadQueuedChanges } from "./publish-review-data";

export async function savedReleaseQueue(
  data: Pick<CmsDataAdapter, "listCollections" | "listRecords">,
  flush: () => Promise<unknown>,
  signal: AbortSignal
) {
  if (await flush() === false) throw new Error("Save or resolve the open record first. Your editor is still open.");
  signal.throwIfAborted();
  const changes = await loadQueuedChanges(data, signal);
  signal.throwIfAborted();
  return changes.map(({ collection, id, modifiedAt, title, addressChange }) => ({
    version: { collectionId: collection.id, id, modifiedAt },
    title: addressChange
      ? `${title} · ${addressChange.from} → ${addressChange.to} (${addressChange.redirect ? "permanent redirect" : "no redirect"})`
      : title
  }));
}

export function formatReleaseTime(instant: string, zone: LocalReleaseZone) {
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
  }).format(new Date(instant));
  return `${date} ${zone === "UTC" ? "UTC" : "Johannesburg"}`;
}

export function releaseNotice(release: LocalRelease) {
  switch (release.status) {
    case "stale": return release.changed?.length
      ? `Release stopped. ${release.changed.slice(0, 3).join(", ")} changed since review. Review again.`
      : "Release stopped. Published content or redirects changed. Review again.";
    case "denied": return "Release stopped. The approving editor no longer has permission.";
    case "build_failed": return "Content published locally. The JSON build failed. Retry the same revision.";
    case "scheduled": return `Scheduled for ${formatReleaseTime(release.scheduledAt!, release.zone!)}.`;
    case "built": return "Content published locally. JSON build ready.";
    case "superseded": return `Published manually on ${formatReleaseTime(release.publishedAt!, release.zone ?? "Africa/Johannesburg")}.${release.scheduledAt ? " Schedule cleared." : ""}`;
    case "cancelled": return "Release cancelled. The items remain in the queue.";
    case "staged": return "Staged for review";
  }
}
