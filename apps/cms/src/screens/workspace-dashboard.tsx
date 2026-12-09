import { useState } from "react";
import type { AuthUser } from "@three-acts/auth";
import { cn } from "@three-acts/utils";
import { ArrowDownAZ, ArrowDownZA, ArrowRight, ArrowUpRight, Globe2, LayoutGrid, List, Monitor, PanelsTopLeft } from "lucide-react";
import type { ClientWorkspace } from "../cms/resolve-backend";
import { WORKSPACES_PATH, workspacePath } from "../cms/workspace-paths";
import { Button, buttonVariants, focusRing, Input, Logo, Select } from "../components/atoms";
import { AccountMenu } from "../components/workspace/account-menu";

export type WorkspaceDirectory =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; workspaces: ClientWorkspace[] };

type OverviewProps = {
  directory: WorkspaceDirectory;
  onRetry: () => void;
  onSignOut: () => Promise<void>;
  unavailableWorkspace: boolean;
  user: AuthUser;
};

type View = "grid" | "list";
type Filter = "all" | "connected";
const byName = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const sortOptions = [
  { value: "ascending", label: "Name A–Z", icon: <ArrowDownAZ aria-hidden="true" size={14} /> },
  { value: "descending", label: "Name Z–A", icon: <ArrowDownZA aria-hidden="true" size={14} /> }
];

export function WorkspaceDashboard({ directory, onRetry, onSignOut, unavailableWorkspace, user }: OverviewProps) {
  const workspaces = directory.status === "ready" ? directory.workspaces : [];
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("ascending");
  const [view, setView] = useState<View>("grid");
  const [filter, setFilter] = useState<Filter>("all");
  const connectedCount = workspaces.filter(({ siteUrl }) => Boolean(siteUrl)).length;
  const search = query.trim().toLowerCase();
  const shown = workspaces
    .filter((workspace) => filter === "all" || Boolean(workspace.siteUrl))
    .filter(({ name, slug, siteUrl }) => [name, slug, siteUrl].some((value) => value?.toLowerCase().includes(search)))
    .sort((left, right) => (sort === "ascending" ? 1 : -1) * byName.compare(left.name, right.name));

  return (
    <div className="min-h-dvh bg-cms-bg text-cms-text">
      <header className="border-b border-cms-line-strong bg-cms-surface">
        <div className="mx-auto flex h-14 max-w-310 items-center justify-between gap-4 px-4 sm:px-8">
          <a className={cn("inline-flex min-w-0 items-center gap-2.5 rounded-cms text-ui-lg font-semibold", focusRing)} href={WORKSPACES_PATH}>
            <Logo alt="" className="size-5" /> Three Acts CMS
          </a>
          <AccountMenu onSignOut={onSignOut} user={user} />
        </div>
      </header>
      <div className="mx-auto grid max-w-310 gap-6 px-4 pb-12 pt-6 sm:px-8 sm:pt-8 lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-9">
        <aside aria-label="Workspace filters" className="lg:border-r lg:border-cms-line-strong lg:pr-5">
          {directory.status === "ready" && workspaces.length > 0 ? (
            <div className="flex flex-wrap gap-2 lg:grid lg:gap-1.5" role="group" aria-label="Filter workspaces">
              <FilterButton count={workspaces.length} active={filter === "all"} icon={PanelsTopLeft} onClick={() => setFilter("all")}>All workspaces</FilterButton>
              <FilterButton count={connectedCount} active={filter === "connected"} icon={Globe2} onClick={() => setFilter("connected")}>Connected sites</FilterButton>
            </div>
          ) : null}
        </aside>
        <main className="min-w-0">
          <h1 className="m-0 text-display font-semibold tracking-tight">Client workspaces</h1>
          <p className="mt-2 text-ui-lg text-cms-muted">Choose a client to open its CMS.</p>
          {unavailableWorkspace ? (
            <p className="mt-4 rounded-cms border border-cms-draft-line bg-cms-draft-surface px-3 py-2 text-ui-lg text-cms-draft" role="alert">
              That workspace is unavailable. Choose a workspace below.
            </p>
          ) : null}
          {directory.status === "loading" ? (
            <p className="mt-6 text-ui-lg text-cms-muted" role="status">Loading workspaces…</p>
          ) : directory.status === "error" ? (
            <div className="mt-6 rounded-cms-lg border border-cms-line-strong bg-cms-surface p-5">
              <p className="text-ui-lg" role="alert">Workspaces could not load. {directory.message}</p>
              <Button className="mt-3" onClick={onRetry} variant="primary">Try again</Button>
            </div>
          ) : workspaces.length === 0 ? (
            <p className="mt-6 rounded-cms-lg border border-cms-line-strong bg-cms-surface p-5 text-ui-lg text-cms-muted">Ask your administrator for access to a client workspace.</p>
          ) : (
            <>
              <div className="mt-5 grid gap-2 sm:flex sm:items-center">
                <Input aria-label="Search workspaces" frameClassName="sm:flex-1" onChange={(event) => setQuery(event.target.value)} placeholder="Search workspaces" type="search" value={query} />
                <div className="flex items-center justify-between gap-2 sm:justify-start">
                  <Select ariaLabel="Sort workspaces" className="w-32" onValueChange={setSort} options={sortOptions} value={sort} />
                  <div aria-label="Workspace view" className="inline-flex gap-px rounded-cms border border-cms-line-strong bg-cms-surface p-px" role="group">
                    <ViewButton active={view === "grid"} icon={LayoutGrid} label="Grid view" onClick={() => setView("grid")} />
                    <ViewButton active={view === "list"} icon={List} label="List view" onClick={() => setView("list")} />
                  </div>
                </div>
              </div>
              <p aria-live="polite" className="my-3 text-ui text-cms-subtle">{shown.length} {shown.length === 1 ? "workspace" : "workspaces"}</p>
              {shown.length ? (
                <ul className={cn("m-0 grid list-none p-0", view === "grid" ? "grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-4" : "gap-2")}>
                  {shown.map((workspace) => <WorkspaceCard key={workspace.slug} view={view} workspace={workspace} />)}
                </ul>
              ) : (
                <div className="rounded-cms-lg border border-dashed border-cms-line-strong px-4 py-9 text-center">
                  <p className="text-ui-lg font-semibold">{search ? "No matching workspaces" : "No connected sites yet"}</p>
                  <Button className="mt-2" onClick={() => search ? setQuery("") : setFilter("all")} variant="ghost">{search ? "Clear search" : "Show all workspaces"}</Button>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function FilterButton({ active, children, count, icon: Icon, onClick }: {
  active: boolean; children: string; count: number; icon: typeof Globe2; onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={cn("flex min-h-9 min-w-0 items-center gap-2 rounded-cms px-2.5 text-ui lg:w-full", focusRing,
        active ? "bg-cms-raised font-semibold text-cms-text" : "text-cms-muted hover:bg-cms-surface hover:text-cms-text")}
      onClick={onClick}
      type="button"
    >
      <Icon aria-hidden="true" size={15} /> {children}
      <span aria-hidden="true" className="ml-auto pl-1 tabular-nums text-cms-subtle">{count}</span>
    </button>
  );
}

function ViewButton({ active, icon: Icon, label, onClick }: {
  active: boolean; icon: typeof LayoutGrid; label: string; onClick: () => void;
}) {
  return (
    <button aria-label={label} aria-pressed={active} className={cn("grid h-6 min-w-8 place-items-center rounded-cms-sm pointer-coarse:min-h-10 pointer-coarse:min-w-10",
      active ? "bg-cms-elevated text-cms-text" : "text-cms-muted hover:bg-cms-raised", focusRing)} onClick={onClick} title={label} type="button">
      <Icon aria-hidden="true" size={14} />
    </button>
  );
}

function WorkspaceCard({ view, workspace }: { view: View; workspace: ClientWorkspace }) {
  const { name, previewImageUrl, siteUrl, slug } = workspace;
  const [failedImage, setFailedImage] = useState<string | undefined>();
  const grid = view === "grid";
  const showImage = previewImageUrl && failedImage !== previewImageUrl;
  return (
    <li className={cn("min-w-0 rounded-cms-lg border border-cms-line-strong bg-cms-surface hover:border-cms-track", !grid && "sm:flex sm:items-stretch")}>
      <a
        aria-label={`Open ${name} CMS`}
        className={cn("group flex min-w-0 items-center rounded-cms-lg text-cms-text", focusRing, grid ? "flex-col items-stretch" : "flex-1")}
        href={workspacePath(slug)}
      >
        <div className={cn("grid shrink-0 place-items-center overflow-hidden bg-cms-raised",
          grid ? "aspect-[16/10] w-full rounded-t-[7px] border-b border-cms-line-strong" : "ml-3 size-9 rounded-cms")}>
          {showImage ? (
            <img alt="" className="size-full object-cover object-top" decoding="async" loading="lazy" onError={() => setFailedImage(previewImageUrl)} referrerPolicy="no-referrer" src={previewImageUrl} />
          ) : (
            <Monitor aria-hidden="true" className="text-cms-subtle" size={grid ? 32 : 16} strokeWidth={1.5} />
          )}
        </div>
        <div className={cn("flex min-w-0 flex-1 items-center justify-between gap-3 px-3", grid ? "min-h-14 py-3" : "min-h-14 py-2")}>
          <h2 className="m-0 min-w-0 break-words text-ui-lg font-semibold">{name}</h2>
          <span className="flex shrink-0 items-center gap-1 text-ui text-cms-muted group-hover:text-cms-text">
            <span className={cn(!grid && "hidden md:inline")}>Open CMS</span><ArrowRight aria-hidden="true" size={14} />
          </span>
        </div>
      </a>
      <div className={cn("flex min-w-0 items-center border-t border-cms-line px-3 py-1.5", !grid && "sm:max-w-56 sm:border-l sm:border-t-0")}>
        {siteUrl ? (
          <a aria-label={`Visit ${name} website (opens in a new tab)`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "max-w-full shrink px-0.5")} href={siteUrl} rel="noreferrer" target="_blank">
            <Globe2 aria-hidden="true" className="shrink-0" size={13} />
            <span className="min-w-0 truncate">{new URL(siteUrl).host}</span>
            <ArrowUpRight aria-hidden="true" className="shrink-0" size={13} />
          </a>
        ) : (
          <span className="text-ui text-cms-subtle">CMS only</span>
        )}
      </div>
    </li>
  );
}
