import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { editorGeneration, isEditorLocked } from "../../auth/editor-lock";

type ListState<T> = { status: "loading" } | { status: "error" } | { status: "ready"; view: T };

/** Team and Members keep their search while a fresh directory prompts a
 * fresh list. A read started before a confirmed mutation cannot undo it. */
export function useMemberList<T>(read: () => Promise<T>, authority: object) {
  const [state, setState] = useState<ListState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);

  useEffect(() => {
    const current = ++revision.current;
    let cancelled = false;
    const generation = editorGeneration();
    const active = () => !cancelled && current === revision.current && generation === editorGeneration() && !isEditorLocked();
    read().then(
      (view) => active() && setState({ status: "ready", view }),
      () => active() && setState({ status: "error" })
    );
    return () => { cancelled = true; };
  }, [attempt, authority, read]);

  const update = useCallback((next: SetStateAction<ListState<T>>) => {
    revision.current++;
    setState(next);
  }, []);

  function reload() {
    if (state.status === "error") setState({ status: "loading" });
    setAttempt((count) => count + 1);
  }

  return { state, update, reload };
}
