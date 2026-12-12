import { useEffect, useState } from "react";
import { ArrowRightIcon, ShareNetworkIcon } from "@phosphor-icons/react";
import { ApiRequestError } from "@three-acts/sdk";
import type { ProjectSharingView } from "@three-acts/authoring/agency";
import type { AgencyClient } from "../../cms/agency-client";
import { sitePath } from "../../cms/workspace-paths";
import { Button, Modal, StatusBadge } from "../atoms";

type Props = {
  load: NonNullable<AgencyClient["projectSharing"]>;
  workspace: { key: string; slug: string };
  project: { key: string; name: string };
};

const journalRoutes = ["/blog", "/blog/[slug]", "/blog/category/[slug]", "/authors/[slug]"];

function SharingMap({ view, workspace }: { view: ProjectSharingView; workspace: string }) {
  if (!view) return <p className="m-0">This project no longer shares collections. Each site uses its own content.</p>;
  const { source, collections, readers } = view;
  const labels = new Map(collections.map(({ id, label }) => [id, label]));
  const journal = readers.some((reader) => reader.journal);
  return (
    <div className="flex flex-col gap-4 [overflow-wrap:anywhere]">
      <div>
        <h3 className="m-0 text-ui font-medium text-cms-muted">Edit shared content in</h3>
        <a className="inline-flex max-w-full items-center gap-1 rounded-cms text-ui-lg font-semibold text-cms-text underline-offset-2 hover:underline" href={sitePath(workspace, source.slug)}>
          {source.name}<ArrowRightIcon aria-hidden="true" className="shrink-0" size={13} />
        </a>
        <p className="m-0 mt-1">{collections.map(({ label }) => label).join(", ") || "No published collections are available to share."}</p>
      </div>
      <section>
        <h3 className="m-0 mb-1.5 text-ui font-medium text-cms-muted">What other sites can read</h3>
        {readers.length ? (
          <ul className="m-0 list-none divide-y divide-cms-line rounded-cms-lg border border-cms-line-strong bg-cms-surface p-0">
            {readers.map((reader) => (
              <li className="flex flex-col gap-1 px-3 py-2" key={reader.slug}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{reader.name}</span>
                  {reader.journal && <StatusBadge label="Uses this journal" tone="success" />}
                </div>
                <span className="text-cms-muted">{reader.collectionIds.map((id) => labels.get(id)).join(", ") || "No collections available"}</span>
              </li>
            ))}
          </ul>
        ) : <p className="m-0">No other sites in this project yet.</p>}
      </section>
      {journal && (
        <section>
          <h3 className="m-0 mb-1.5 text-ui font-medium text-cms-muted">Pages that rebuild with this journal</h3>
          <div className="flex flex-wrap gap-x-3 gap-y-1">{journalRoutes.map((route) => <code key={route}>{route}</code>)}</div>
        </section>
      )}
      <p className="m-0 text-cms-muted">
        Only published content is shared. Customer records and orders stay separate.
        {labels.has("products") ? " Product descriptions do not grant permission to sell." : ""}
        {" "}To request a change, tell your agency which sites and collections to include.
      </p>
    </div>
  );
}

export function ProjectSharing({ load, project, workspace }: Props) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ view: ProjectSharingView } | { error: string } | { pending: "Try again" | "Refresh" }>({ pending: "Refresh" });

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void load(workspace.key, project.key, controller.signal).then(
      (view) => {
        if (!controller.signal.aborted) setResult({ view });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setResult({ error: error instanceof ApiRequestError && error.code === "project_content_unconfigured"
          ? "Ask your agency to check the source site, readers and shared collections, then try again."
          : "Couldn’t load sharing. Check your connection and workspace access, then try again." });
      }
    );
    return () => controller.abort();
  }, [attempt, load, open, project.key, workspace.key]);

  const loading = "pending" in result;
  const action = loading ? result.pending : "error" in result ? "Try again" : "Refresh";
  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={`Sharing for ${project.name}`}
        onClick={() => { setResult({ pending: "Refresh" }); setOpen(true); }}
      >
        <ShareNetworkIcon aria-hidden="true" size={13} />Sharing
      </Button>
      <Modal
        footer={
          <Button
            aria-disabled={loading}
            onClick={() => {
              if (loading) return;
              setResult({ pending: action });
              setAttempt((current) => current + 1);
            }}
          >
            {action}
          </Button>
        }
        onClose={() => setOpen(false)}
        open={open}
        title={`Sharing for ${project.name}`}
      >
        {loading ? <p className="m-0" role="status">Checking shared collections…</p>
          : "error" in result ? <p className="m-0" role="alert">{result.error}</p>
          : <SharingMap view={result.view} workspace={workspace.slug} />}
      </Modal>
    </>
  );
}
