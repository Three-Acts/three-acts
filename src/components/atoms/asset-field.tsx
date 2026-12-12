import { useEffect, useState } from "react";
import type { MediaFileOption } from "../../lib/media-files";
import { FileTextIcon, FilmStripIcon, ImageIcon } from "@phosphor-icons/react";
import { getAssetMeta } from "./asset-meta";
import { AssetTile, rejectedNoteId } from "./asset-tile";
import { FileDropZone } from "./file-drop-zone";
import { assetObjectName, fileNameFromMedia, mediaMetaLine } from "./file-utils";

type AssetKind = "image" | "video" | "file";

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "avif", "svg"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm", "mov", "m4v"]);

function kindFromAccept(accept?: string): AssetKind {
  if (accept?.startsWith("image/")) {
    return "image";
  }

  if (accept?.startsWith("video/")) {
    return "video";
  }

  return "file";
}

/** Extension first (the value the field actually holds); `accept` only fills in when the extension is inconclusive. */
function kindFromUrl(url: string, accept?: string): AssetKind {
  const path = url.split(/[?#]/)[0];
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();

  if (IMAGE_EXTENSIONS.has(extension)) {
    return "image";
  }

  if (VIDEO_EXTENSIONS.has(extension)) {
    return "video";
  }

  return kindFromAccept(accept);
}

/**
 * Returns an icon element rather than a component reference: assigning the
 * component itself to a variable and rendering it as `<Icon />` recreates a
 * "component" on every render, which `react-hooks/static-components` flags.
 */
function renderKindIcon(kind: AssetKind, size: number) {
  if (kind === "image") {
    return <ImageIcon aria-hidden="true" className="text-cms-muted" size={size} />;
  }

  if (kind === "video") {
    return <FilmStripIcon aria-hidden="true" className="text-cms-muted" size={size} />;
  }

  return <FileTextIcon aria-hidden="true" className="text-cms-muted" size={size} />;
}

function kindNoun(kind: AssetKind): string {
  if (kind === "image") {
    return "image";
  }

  if (kind === "video") {
    return "video";
  }

  return "file";
}

type AssetControlProps = {
  accept?: string;
  /** Id of whichever file input is currently mounted, so `FormField`'s label stays wired to it. */
  inputId: string;
  isUploading: boolean;
  /** The field's label, so Replace and Delete name their object ("Delete attachment file"). */
  label?: string;
  loadFiles?: () => Promise<MediaFileOption[]>;
  onClear: () => void;
  onFile: (file: File) => void;
  value: string;
  readOnly?: boolean;
};

/** Webflow-style asset picker: a drop zone when empty, a preview card with actions once a file is set. */
export function AssetControl({ accept, inputId, isUploading, label, loadFiles, onClear, onFile, value, readOnly }: AssetControlProps) {
  const uploaded = getAssetMeta(value);
  const [linked, setLinked] = useState<{ load: typeof loadFiles; file: MediaFileOption }>();
  useEffect(() => {
    if (!loadFiles || !value || uploaded) return;
    let active = true;
    void loadFiles().then((files) => {
      const file = files.find((option) => option.href === value);
      if (active) setLinked(file ? { load: loadFiles, file } : undefined);
    }).catch(() => {
      // Missing library access must never prevent opening the saved URL.
      if (active) setLinked(undefined);
    });
    return () => { active = false; };
  }, [loadFiles, uploaded, value]);
  const [hasRejectedFile, setHasRejectedFile] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  // Reset the per-file UI state whenever the stored value itself changes
  // (a fresh upload, a replace, a record switch) — set during render, the
  // same "adjust state when a prop changes" shape `useCmsWorkspace` already
  // uses for `prevFilteredRecords`, not inside an effect.
  const [trackedValue, setTrackedValue] = useState(value);
  if (value !== trackedValue) {
    setTrackedValue(value);
    setHasRejectedFile(false);
    setMediaFailed(false);
    setNaturalSize(null);
  }

  function acceptFile(file: File) {
    setHasRejectedFile(false);
    onFile(file);
  }

  if (!value) {
    if (readOnly) {
      return <p className="m-0 text-ui text-cms-subtle">No asset</p>;
    }
    const kind = kindFromAccept(accept);

    return (
      <div className="grid gap-1.5">
        <FileDropZone
          accept={accept}
          icon={renderKindIcon(kind, 16)}
          describedBy={hasRejectedFile ? rejectedNoteId(inputId) : undefined}
          inputId={inputId}
          isUploading={isUploading}
          onFiles={(files) => {
            const file = files[0];
            if (file) {
              acceptFile(file);
            }
          }}
          onRejected={() => setHasRejectedFile(true)}
          subtitle="or click to browse for a file"
          title={`Drag your ${kindNoun(kind)} here`}
        />
        <AssetTile.RejectedNote id={rejectedNoteId(inputId)} visible={hasRejectedFile} />
      </div>
    );
  }

  const kind = kindFromUrl(value, accept);
  const meta = uploaded ?? (linked && linked.load === loadFiles && linked.file.href === value ? linked.file : undefined);
  const fileName = fileNameFromMedia({ src: value, fileName: meta?.fileName });
  const dimensionLabel = kind === "image" && naturalSize ? `${naturalSize.width} × ${naturalSize.height}` : null;
  const detailLabel = mediaMetaLine(fileName, meta?.size, undefined, dimensionLabel);

  return (
    <div className="grid min-w-0 self-start gap-1.5">
      <AssetTile.Root label={fileName}>
        <AssetTile.Preview>
          {kind === "image" && !mediaFailed ? (
            <img
              alt=""
              // Logos and icons are often square or transparent: show all of it in the wide tile.
              className="size-full object-contain"
              onError={() => setMediaFailed(true)}
              onLoad={(event) => {
                const target = event.currentTarget;
                setNaturalSize({ width: target.naturalWidth, height: target.naturalHeight });
              }}
              src={value}
            />
          ) : kind === "video" && !mediaFailed ? (
            <video
              className="size-full object-contain"
              muted
              onError={() => setMediaFailed(true)}
              playsInline
              preload="metadata"
              src={value}
            />
          ) : (
            <AssetTile.Icon>{renderKindIcon(kind, 22)}</AssetTile.Icon>
          )}
        </AssetTile.Preview>
        <AssetTile.Details>
          <div className="min-w-0 px-0.5" title={fileName}>
            <AssetTile.Title>{fileName}</AssetTile.Title>
            {detailLabel ? <AssetTile.Meta>{detailLabel}</AssetTile.Meta> : null}
          </div>
          <AssetTile.OpenLink asButton={readOnly} href={value} label={`Open ${fileName} in new tab`}>Open</AssetTile.OpenLink>
          {readOnly ? null : (
            <AssetTile.Actions>
              <AssetTile.Replace
                accept={accept}
                describedBy={hasRejectedFile ? rejectedNoteId(inputId) : undefined}
                inputId={inputId}
                isUploading={isUploading}
                object={assetObjectName(label, kindNoun(kind))}
                onFile={acceptFile}
                onRejected={() => setHasRejectedFile(true)}
              />
              <AssetTile.Delete object={assetObjectName(label, kindNoun(kind))} onClick={onClear} />
            </AssetTile.Actions>
          )}
        </AssetTile.Details>
      </AssetTile.Root>
      <AssetTile.RejectedNote id={rejectedNoteId(inputId)} visible={hasRejectedFile} />
    </div>
  );
}
