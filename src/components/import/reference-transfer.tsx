import { useMemo } from "react";
import type { CmsField } from "../../cms/types";
import type { CsvTable } from "../../lib/csv";
import type { ImportMapping, ImportReferenceIndexes } from "../../lib/import-preview";
import { transferTargets, type ReferenceTransfer } from "../../lib/reference-transfer";
import { Button, Select } from "../atoms";
import { Toggle } from "../atoms/editor";

type Props = {
  fields: CmsField[];
  mapping: ImportMapping;
  table: CsvTable;
  indexes?: ImportReferenceIndexes;
  disabled: boolean;
  transfer?: ReferenceTransfer;
  onChange: (map?: ReferenceTransfer) => void;
  onRetry: () => void;
};

export function ReferenceTransferPanel({ fields, mapping, table, indexes, disabled, transfer, onChange, onRetry }: Props) {
  const targets = useMemo(() => transferTargets(fields, table, mapping, indexes), [fields, table, mapping, indexes]);
  const missing = targets.filter(({ choices, key }) => !choices?.has(transfer?.get(key) ?? ""));
  return (
    <section className="grid gap-2 border-b border-cms-line bg-cms-surface p-3">
      <Toggle checked={Boolean(transfer)} disabled={disabled} label="Map references from another workspace" onChange={(active) => onChange(active ? new Map() : undefined)} />
      {transfer ? <>
        <p className="m-0 text-cms-muted" role="status">
          {targets.length ? `Dry run · ${targets.length - missing.length} of ${targets.length} references mapped. Each choice applies to every row.` : "Map a reference column below to see its original IDs here."}
        </p>
        {targets.map(({ choices, field, key, source }) => {
          const entries = [...(choices ?? [])];
          const duplicates = new Set(entries.map(([, title]) => title)).size !== entries.length;
          return (
            <div className="grid min-w-0 gap-1" key={key}>
              <span className="break-words font-medium">{field.label} · {source}</span>
              {!choices?.size ? <span className="text-cms-danger">{choices ? "No destination records. Import those records first." : "Destination records unavailable."}</span> :
                <Select
                  ariaLabel={`Destination for ${field.label} ${source}`}
                  disabled={disabled}
                  onValueChange={(value) => onChange(new Map(transfer).set(key, value))}
                  options={[{ label: "Choose a destination…", value: "" }, ...entries.map(([value, title]) => ({
                    label: duplicates ? `${title} · ${value}` : title, value
                  }))]}
                  value={transfer.get(key) ?? ""}
                />}
              {duplicates ? <span className="text-cms-subtle">Some names match. Check the destination ID.</span> : null}
            </div>
          );
        })}
        {targets.some(({ choices }) => !choices?.size) ? <Button className="justify-self-start" disabled={disabled} onClick={onRetry}>Reload destinations</Button> : null}
      </> : null}
    </section>
  );
}
