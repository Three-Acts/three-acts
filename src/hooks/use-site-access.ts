import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { editorGeneration, isEditorLocked } from "../auth/editor-lock";
import { listenForAccessChecks } from "../cms/dashboard-access";
import type { CmsSiteFeatures } from "../cms/resolve-backend";
import { FORM_SUBMISSIONS_ID } from "../components/site/site-areas";
import { useCollections, useWorkspace, type CollectionsView } from "../workspace";
import { removeOperationalCollections, requiresOperator } from "../workspace/collections";

/** The site connection outlives an authority check. Only replace capabilities
 * on a current response, never a late read from before the session locked. */
export function useSiteAccess(loadFeatures: (signal: AbortSignal) => Promise<CmsSiteFeatures>) {
  const [features, setFeatures] = useState<CmsSiteFeatures | null>();
  const [attempt, setAttempt] = useState(0);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let pending: AbortController | undefined;
    const suspend = () => {
      pending?.abort();
      // Keep the workspace and unprivileged drafts mounted. Never reuse the
      // previous session's People view or its open dialogs on restoration.
      setFeatures((last) => last && { ...last, operations: false, managesShopAccounts: false });
    };
    const refresh = async () => {
      if (isEditorLocked()) return;
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      const generation = editorGeneration();
      const invalid = () => controller.signal.aborted || generation !== editorGeneration() || isEditorLocked();
      try {
        const enabled = await loadFeatures(controller.signal);
        if (invalid()) return;
        setFeatures(enabled);
        setRefreshFailed(false);
      } catch {
        if (invalid()) return;
        suspend();
        setFeatures((last) => last ?? null);
        setRefreshFailed(true);
      }
      setRevision((current) => current + 1);
    };
    void refresh();
    const stop = listenForAccessChecks(refresh);
    window.addEventListener("editor-session-locked", suspend);
    return () => {
      pending?.abort();
      stop();
      window.removeEventListener("editor-session-locked", suspend);
    };
  }, [attempt, loadFeatures]);

  const retry = useCallback(() => {
    setFeatures((last) => last ?? undefined);
    setAttempt((current) => current + 1);
  }, []);
  return { features, revision, refreshFailed, retry };
}

const selectHasOperations = (view: CollectionsView) => view.items.some(({ id }) => requiresOperator(id));

/** Refresh the registry once for every completed permission check. A site's
 * Forms read access is independent of operator status. */
export function useCollectionAccess(operations: boolean | undefined, revision: number, loadingCollections: boolean) {
  const { actions, store } = useWorkspace();
  const hasOperations = useCollections(selectHasOperations);
  useLayoutEffect(() => {
    // The collections request can be slower than the capability check or
    // unavailable altogether. Don't leave privileged rows on screen until then.
    if (operations === false && hasOperations) store.set(removeOperationalCollections);
  }, [hasOperations, operations, store]);
  const checked = useRef(revision);
  useEffect(() => {
    if (checked.current === revision || loadingCollections || isEditorLocked()) return;
    checked.current = revision;
    const refresh = async () => {
      await actions.collections.refresh();
      if (!isEditorLocked() && store.get().collections.activeId === FORM_SUBMISSIONS_ID) await actions.list.refresh();
    };
    void refresh();
  }, [actions, revision, loadingCollections, store]);
}
