import { useCallback, useRef, useState } from "react";
import { useCmsBackend } from "../cms/backend-context";
import { describeCmsError } from "../cms/errors";
import { apiFetch } from "../lib/api-client";

type DeployTrigger = {
  triggered: boolean;
  state: string;
  jobId?: string;
  baselineDeploymentId?: string;
  triggeredAt: string;
  message?: string;
};

type DeployStatus = {
  state: string;
  id?: string;
  url?: string;
  readyAt?: string;
  message?: string;
};

type PublishProgress = {
  phase: "publishing" | "deploying" | "ready" | "unconfigured" | "failed" | "pending";
  title: string;
  description: string;
  canRetryDeployment: boolean;
};

// A missing/transient status is not a terminal deployment result.
const TERMINAL_STATES = new Set(["READY", "ERROR", "CANCELED"]);
const PROGRESS_LABEL: Record<string, string> = {
  QUEUED: "Site rebuild queued",
  INITIALIZING: "Preparing site rebuild",
  BUILDING: "Building the site"
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Publishing saves queued content snapshots, then requests and observes a site
 * rebuild. Keep its outcome in the workspace so a
 * failed rebuild remains recoverable even when the publish queue is empty.
 */
export function usePublish({ beforePublish, onPublished }: { beforePublish?: () => Promise<unknown>; onPublished?: () => void } = {}) {
  const backend = useCmsBackend();
  const [isPublishing, setIsPublishing] = useState(false);
  const [progress, setProgress] = useState<PublishProgress | null>(null);
  const isPublishingRef = useRef(false);

  const run = useCallback(async (promoteQueue: boolean) => {
    // State alone cannot prevent two clicks in the same render frame.
    if (isPublishingRef.current) return;
    isPublishingRef.current = true;
    setIsPublishing(true);

    const initial = {
      phase: promoteQueue ? "publishing" as const : "deploying" as const,
      title: promoteQueue ? "Preparing queued content" : "Requesting site rebuild",
      description: promoteQueue ? "Checking and saving queued items before rebuilding the site." : "Rebuilding with the current published content. Saved drafts stay private.",
      canRetryDeployment: false
    };
    setProgress(initial);
    let contentReady = !promoteQueue;


    try {
      if (promoteQueue) {
        // The open record's pending edits are saved first, so the queue is
        // read with them and no autosave races the publish (best effort: a
        // failed save stays reported in the editor).
        await beforePublish?.().catch(() => {});
        const { published } = await backend.data.publishQueued();
        contentReady = true;
        onPublished?.();
        setProgress({
          phase: "deploying",
          title: "Requesting site rebuild",
          description: published > 0 ? `${published} queued item${published === 1 ? " is" : "s are"} saved for publication. The live site still needs a successful rebuild.` : "No items were queued. Rebuilding with the current published content.",
          canRetryDeployment: false
        });
      }

      const trigger = await apiFetch<DeployTrigger>("/deploy", { method: "POST" });
      if (!trigger.triggered) {
        setProgress({
          phase: "unconfigured",
          title: "Site rebuild not configured",
          description: `Content is saved, but a site rebuild was not started. ${trigger.message ?? "Configure publishing to update the live site, then retry."}`,
          canRetryDeployment: true
        });
        return;
      }

      setProgress({ phase: "deploying", title: "Site rebuild queued", description: "Content is saved. Waiting for the live site rebuild to finish.", canRetryDeployment: false });
      await sleep(2500);
      const { baselineDeploymentId, triggeredAt } = trigger;
      let status: DeployStatus = { state: "pending" };
      let deploymentId: string | undefined;

      for (let attempt = 0; attempt < 80; attempt += 1) {
        const query = deploymentId
          ? `id=${encodeURIComponent(deploymentId)}`
          : `${baselineDeploymentId ? `after=${encodeURIComponent(baselineDeploymentId)}&` : ""}since=${encodeURIComponent(triggeredAt)}`;
        status = await apiFetch<DeployStatus>(`/deploy-status?${query}`);
        if (status.state === "unconfigured") break;
        if (!deploymentId && status.id) deploymentId = status.id;
        if (deploymentId && TERMINAL_STATES.has(status.state)) break;
        setProgress({ phase: "deploying", title: PROGRESS_LABEL[status.state] ?? "Waiting for site rebuild", description: "Content is saved. The live update is still in progress.", canRetryDeployment: false });
        await sleep(2500);
      }

      if (status.state === "READY") {
        setProgress({ phase: "ready", title: "Site updated", description: "The site rebuild finished successfully. Published content is live.", canRetryDeployment: false });
      } else if (status.state === "ERROR" || status.state === "CANCELED") {
        setProgress({ phase: "failed", title: "Site rebuild failed", description: `Content is saved, but the live update ${status.state === "CANCELED" ? "was canceled" : "failed"}. Retry the rebuild to publish the saved content.`, canRetryDeployment: true });
      } else {
        setProgress({ phase: "pending", title: "Live update not confirmed", description: status.state === "unconfigured" ? (status.message ?? "A site rebuild was started, but live status tracking is unavailable. Check the deployment before rebuilding again.") : "The site rebuild is taking longer than expected. Check the deployment for its final result.", canRetryDeployment: false });
      }
    } catch (error) {
      setProgress({
        phase: "failed",
        title: contentReady ? "Site rebuild failed" : "Queued content could not be published",
        description: `${contentReady ? "Content is saved. The live update has not been confirmed. " : "No site rebuild was requested. "}${describeCmsError(error)}`,
        canRetryDeployment: contentReady
      });
    } finally {
      isPublishingRef.current = false;
      setIsPublishing(false);
    }
  }, [backend, beforePublish, onPublished]);

  const publish = useCallback(() => run(true), [run]);
  const retryDeployment = useCallback(() => run(false), [run]);
  return { publish, retryDeployment, isPublishing, progress };
}
