import { useEffect, useRef } from "react";
import { isEditorLocked } from "../../auth/editor-lock";
import { Button } from "../atoms";

type Props = {
  loading: boolean;
  status: string;
  title: string;
  description: string;
  onRetry: () => void;
};

/** Before a confirmed read, a table with zero rows would suggest there is no content. */
export function CollectionLoadState({ loading, status, title, description, onRetry }: Props) {
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (loading || isEditorLocked()) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) retry.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [loading]);

  if (loading) return <p className="m-0 text-ui text-cms-muted" role="status">{status}</p>;
  return (
    <div className="grid max-w-95 justify-items-center gap-3">
      <div role="alert">
        <h1 className="m-0 text-ui-lg font-semibold">{title}</h1>
        <p className="m-0 mt-1 text-ui text-cms-muted">{description}</p>
      </div>
      <Button onClick={onRetry} ref={retry} variant="primary">Retry</Button>
    </div>
  );
}
