import type { ReactNode } from "react";
import { Field } from "@base-ui/react/field";
import { cn } from "@three-acts/utils";
import type { PublishStatus } from "../../cms/types";
import type { RecordSort, RecordStatusFilter } from "../../lib/record-query";
import { Button, Select, StatusGlyph, statusDescriptions, statusLabels, type SelectOption } from "../atoms";

const filterStatuses: PublishStatus[] = ["published", "draft", "queued_to_publish", "not_published"];

// Each status says what it means for the live site, in the shared vocabulary
// the table and editor use; the glyphs match the table's badges.
const statusOptions: SelectOption[] = [
  { label: "All statuses", value: "all" },
  ...filterStatuses.map((status) => ({
    label: statusLabels[status],
    value: status,
    icon: <StatusGlyph status={status} />,
    description: `${statusDescriptions[status]}.`
  }))
];

const sortOptions: Array<{ label: string; value: RecordSort }> = [
  { label: "Recently modified", value: "modified-desc" },
  { label: "Name A–Z", value: "name-asc" },
  { label: "Name Z–A", value: "name-desc" },
  { label: "Newest created", value: "created-desc" }
];

/** Layout is separate from the controls so other record views can reuse them. */
export function RecordFilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div aria-label="Filter and sort records" className={cn("flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-cms-line px-3 py-1.5", className)} role="group">
      {children}
    </div>
  );
}

export function RecordStatusControl({ onChange, value }: { onChange: (status: RecordStatusFilter) => void; value: RecordStatusFilter }) {
  return (
    <Field.Root className="flex min-w-0 items-center gap-2">
      <Field.Label className="text-ui text-cms-muted">Status</Field.Label>
      <Select className="w-42" onValueChange={(next) => onChange(next as RecordStatusFilter)} options={statusOptions} value={value} />
    </Field.Root>
  );
}

export function RecordSortControl({ onChange, value }: { onChange: (sort: RecordSort) => void; value: RecordSort }) {
  return (
    <Field.Root className="flex min-w-0 items-center gap-2">
      <Field.Label className="text-ui text-cms-muted">Sort</Field.Label>
      <Select className="w-42" onValueChange={(next) => onChange(next as RecordSort)} options={sortOptions} value={value} />
    </Field.Root>
  );
}

export function RecordResultCount({ className, count, total }: { className?: string; count: number; total: number }) {
  return (
    <span aria-atomic="true" aria-live="polite" className={cn("text-ui tabular-nums text-cms-muted", className)} role="status">
      {count === total ? `${total} record${total === 1 ? "" : "s"}` : `${count} of ${total} records`}
    </span>
  );
}

type RecordFiltersProps = {
  count: number;
  total: number;
  publishable: boolean;
  status: RecordStatusFilter;
  sort: RecordSort;
  onStatusChange: (status: RecordStatusFilter) => void;
  onSortChange: (sort: RecordSort) => void;
};

/** Default composition; individual parts remain available to other views. */
export function RecordFilters({ count, total, publishable, status, sort, onStatusChange, onSortChange }: RecordFiltersProps) {
  const canReset = status !== "all" || sort !== "modified-desc";

  return (
    <RecordFilterBar>
      {publishable ? <RecordStatusControl onChange={onStatusChange} value={status} /> : null}
      <RecordSortControl onChange={onSortChange} value={sort} />
      {canReset ? (
        <Button
          onClick={() => {
            onStatusChange("all");
            onSortChange("modified-desc");
          }}
          title="Reset status and sort"
          variant="ghost"
        >
          Reset view
        </Button>
      ) : null}
      {/* The table footer shows the count; this keeps filter results announced without repeating it on screen. */}
      <RecordResultCount className="sr-only" count={count} total={total} />
    </RecordFilterBar>
  );
}
