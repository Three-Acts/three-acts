import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Field } from "@base-ui/react/field";
import { EyeSlashIcon, FileIcon, ImagesIcon } from "@phosphor-icons/react";
import { useOptionalCmsBackend } from "../../cms/backend-context";
import { cn } from "../../lib/class-names";
import { canPickMedia, mediaFileLoader, pickedMediaValue, type MediaFileOption, type ReusableMediaField } from "../../lib/media-files";
import { Button, focusRing, IconButton, Input, Modal, Tooltip } from "../atoms";
import { mediaMetaLine } from "../atoms/file-utils";

type LibraryPickerProps = {
  field: ReusableMediaField;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  index?: number;
};

/** The same selection path for a field, a structured image cell or one gallery position. */
export function LibraryPicker({ field, value, onChange, disabled, compact, label = field.label, index }: LibraryPickerProps) {
  const data = useOptionalCmsBackend()?.data;
  const [opened, setOpened] = useState<typeof data>();
  const initiator = useRef<HTMLButtonElement | null>(null);
  if (!data) return null;
  const title = `Choose from Assets for ${label}`;
  function close() {
    setOpened(undefined);
    // The dialog unmounts on a pick. A replaced tile may already have moved focus itself.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) initiator.current?.focus({ preventScroll: true });
    });
  }
  const trigger = {
    "aria-label": title, "aria-haspopup": "dialog" as const, disabled,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      initiator.current = event.currentTarget;
      setOpened(data);
    }
  };
  const icon = <ImagesIcon aria-hidden="true" size={14} />;

  return (
    <>
      {compact ? (
        <Tooltip content={title}><IconButton {...trigger}>{icon}</IconButton></Tooltip>
      ) : (
        <Button {...trigger} className="justify-self-start" variant="ghost">{icon}Choose from Assets</Button>
      )}
      {opened === data && !disabled ? (
        <Modal onClose={close} open title={title}>
          <LibraryFiles
            field={field}
            load={mediaFileLoader(data)}
            onPick={(file) => {
              close();
              onChange(pickedMediaValue(field, value, file, index));
            }}
          />
        </Modal>
      ) : null}
    </>
  );
}

function LibraryFiles({ field, load, onPick }: {
  field: ReusableMediaField;
  load: () => Promise<MediaFileOption[]>;
  onPick: (file: MediaFileOption) => void;
}) {
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<MediaFileOption[] | "error" | null>(null);
  useEffect(() => {
    let active = true;
    void load().then(
      files => { if (active) setResult(files); },
      () => { if (active) setResult("error"); }
    );
    return () => { active = false; };
  }, [load, attempt]);

  const term = query.toLowerCase().trim();
  const accepted = Array.isArray(result) ? result.filter(file => canPickMedia(field, file)) : [];
  const matches = accepted.filter(file => [file.label, file.fileName, file.alt].some(text => text?.toLowerCase().includes(term)));
  const message = result === null ? "Loading assets…" : result === "error" ? "Assets didn’t load." : !result.length
    ? "No assets yet. Close to upload a file." : !accepted.length ? "No assets match this field’s file types."
    : !matches.length ? "No matching assets. Try another name or description." : "";

  return (
    <div className="grid min-w-0 gap-2">
      <Field.Root key={attempt}>
        <Field.Label className="sr-only">Search assets</Field.Label>
        <Input autoFocus onValueChange={setQuery} placeholder="Search names and descriptions" type="search" value={query} />
      </Field.Root>
      {message ? (
        <div className="grid justify-items-center gap-2 p-5 text-center text-cms-subtle" role="status">
          {message}
          {result === "error" ? <Button onClick={() => { setResult(null); setAttempt(attempt + 1); }}>Try again</Button> : null}
        </div>
      ) : (
        <ul aria-label="Matching assets" className="m-0 max-h-[min(55vh,26rem)] list-none overflow-y-auto p-1">
          {matches.map(file => (
            <li key={file.href}>
              <button
                aria-label={`Choose ${file.label}`}
                className={cn("flex w-full min-w-0 items-center gap-3 rounded-cms p-2 text-left hover:bg-cms-surface", focusRing)}
                onClick={() => onPick(file)}
                type="button"
              >
                <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-cms border border-cms-line bg-cms-surface text-cms-muted">
                  <FilePreview file={file} />
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate font-medium text-cms-text">{file.label}</span>
                  {file.alt && !file.sensitive ? <span className="truncate text-cms-muted">{file.alt}</span> : null}
                  <span className="truncate text-micro text-cms-subtle">
                    {file.sensitive ? "Sensitive · " : ""}
                    {mediaMetaLine(file.fileName, file.size, file.contentType, file.width && file.height ? `${file.width} × ${file.height}` : null)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FilePreview({ file }: { file: MediaFileOption }) {
  const [failed, setFailed] = useState(false);
  if (file.sensitive) return <EyeSlashIcon aria-label="Sensitive" size={18} />;
  if (!file.contentType?.startsWith("image/")) return <FileIcon aria-hidden="true" size={20} />;
  if (failed) return <ImagesIcon aria-label="Preview unavailable" size={20} />;
  return <img alt="" className="size-full object-cover" loading="lazy" onError={() => setFailed(true)} src={file.href} />;
}
