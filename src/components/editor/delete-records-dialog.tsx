import { useEffect, useState } from "react";
import type { TypedReferenceUse } from "@three-acts/authoring/cms";
import { useCmsBackend } from "../../cms/backend-context";
import { reviewDeletion, type DeletePlan } from "../../lib/delete-relations";
import { useCollections } from "../../workspace";
import { Button, ConfirmDialog, focusRing, Modal } from "../atoms";

type Props = {
  collectionId: string;
  ids: string[];
  title: string;
  description: string;
  onOpen: (use: TypedReferenceUse) => void;
  onClose: () => void;
  onDelete: (groups: string[][]) => void;
};

/** Mount only for an active deletion. Recheck fresh data for each new confirmation. */
export function DeleteRecordsDialog({ collectionId, ids, title, description, onOpen, onClose, onDelete }: Props) {
  const { data } = useCmsBackend();
  const registry = useCollections((view) => view.items);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(ids);
  const [result, setResult] = useState<{ key: string; registry: typeof registry; plan: DeletePlan | null }>();
  const current = result?.key === key && result.registry === registry ? result.plan : undefined;

  useEffect(() => {
    let active = true;
    void reviewDeletion(data, registry, collectionId, JSON.parse(key)).then(
      (plan) => { if (active) setResult({ key, registry, plan }); },
      () => { if (active) setResult({ key, registry, plan: null }); }
    );
    return () => { active = false; };
  }, [attempt, collectionId, data, key, registry]);

  if (current && !current.blockers.length) {
    return <ConfirmDialog description={description} onConfirm={() => onDelete(current.groups)} onOpenChange={(open) => { if (!open) onClose(); }} open title={title} />;
  }
  return (
    <Modal
      footer={<Button onClick={onClose}>Cancel</Button>}
      onClose={onClose}
      open
      title={current ? "Replace references before deleting" : "Checking references"}
    >
      {current === undefined ? <p className="m-0 text-cms-muted" role="status">Checking working and published versions…</p> : current === null ? (
        <div className="flex items-center justify-between gap-2">
          <p className="m-0 text-cms-muted" role="alert">Some references couldn’t be checked. Nothing was deleted.</p>
          <Button onClick={() => { setResult(undefined); setAttempt((value) => value + 1); }}>Retry</Button>
        </div>
      ) : (
        <div className="grid gap-3">
          <p className="m-0 text-cms-muted">
            {current.cycle ? "These selected records refer to one another. Remove a link to break the cycle." :
              "Open a record below and replace its reference, then try deleting again."}
            {current.blockers.some((use) => use.live) ? " For live references, publish the changes or unpublish the referring record first." : ""}
          </p>
          <ul aria-label="Records using this selection" className="m-0 grid list-none gap-2 p-0">
            {current.blockers.map((use) => (
              <li key={JSON.stringify([use.collectionId, use.id, use.field, use.targetId])}>
                <button className={`text-left font-medium text-cms-connection underline underline-offset-2 ${focusRing}`} onClick={() => { onClose(); onOpen(use); }} type="button">
                  {use.title} · {use.fieldLabel}
                </button>
                <p className="m-0 text-cms-subtle">{use.collectionLabel} · {use.live ? use.working ? "Working and live" : "Live" : "Working"}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
