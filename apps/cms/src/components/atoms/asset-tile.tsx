/* eslint-disable react-refresh/only-export-components */
import type { DragEvent, KeyboardEvent, ReactNode } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { cn } from "@three-acts/utils";
import { Button } from "./button";
import { matchesAccept } from "./file-utils";
import { buttonVariants, fileLabelFocusRing, focusRing, mediaActionClass, mediaDangerActionClass } from "./styles";

type RootProps = {
  children: ReactNode;
  label: string;
  stackOnNarrow?: boolean;
  draggable?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onDragStart?: (event: DragEvent<HTMLElement>) => void;
  onDragOver?: (event: DragEvent<HTMLElement>) => void;
  onDrop?: (event: DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
  onMoveKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
};

function Root({
  children,
  label,
  stackOnNarrow,
  draggable,
  isDragging,
  isDropTarget,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMoveKeyDown
}: RootProps) {
  return (
    <article
      aria-label={label}
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-2 rounded-cms border border-cms-track bg-cms-surface p-2 transition-opacity",
        stackOnNarrow && "max-[520px]:grid-cols-1",
        isDragging && "opacity-50",
        isDropTarget && "border-cms-accent"
      )}
      draggable={draggable}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragStart={onDragStart}
      onDrop={onDrop}
      onKeyDown={onMoveKeyDown}
      tabIndex={draggable ? 0 : undefined}
    >
      {children}
    </article>
  );
}

function Preview({ children, aspectRatio }: { children: ReactNode; aspectRatio?: number }) {
  if (aspectRatio) {
    // The details column owns row height; the image's ratio sets the preview
    // width from that height. A square avatar can therefore grow with a taller
    // alt/action stack without leaving a strip under it.
    // On narrow screens, bound both dimensions while keeping the same ratio;
    // a fixed square frame would add an empty strip to landscape previews.
    return <div className="relative aspect-[var(--asset-ratio)] h-full min-h-0 w-auto self-stretch overflow-hidden rounded-cms bg-cms-bg max-[520px]:mx-auto max-[520px]:h-auto max-[520px]:w-[min(10rem,calc(10rem*var(--asset-ratio)))] max-[520px]:self-start" style={{ "--asset-ratio": aspectRatio } as React.CSSProperties}>{children}</div>;
  }

  // File and video icon tiles keep their compact square frame.
  return <div className="aspect-square h-24 w-auto overflow-hidden rounded-cms bg-cms-bg">{children}</div>;
}

function Icon({ children }: { children: ReactNode }) {
  return <div className="grid h-full w-full place-items-center">{children}</div>;
}

function Details({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 content-start gap-1.5">{children}</div>;
}

function Title({ children }: { children: ReactNode }) {
  return <p className="m-0 truncate text-ui font-medium text-cms-text">{children}</p>;
}

function Meta({ children }: { children: ReactNode }) {
  return <p className="m-0 truncate text-ui text-cms-subtle">{children}</p>;
}

function Caption({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>;
}

type ReplaceProps = {
  accept?: string;
  /** The `RejectedNote` id while a refused file is shown. */
  describedBy?: string;
  inputId: string;
  isUploading?: boolean;
  /** What is replaced, e.g. "cover image" (see `assetObjectName`); names the control "Replace cover image". */
  object?: string;
  onFile: (file: File) => void;
  onRejected?: () => void;
};

function Replace({ accept, describedBy, inputId, isUploading, object, onFile, onRejected }: ReplaceProps) {
  return (
    <label
      className={cn(buttonVariants({ variant: "normal" }), mediaActionClass, isUploading ? "cursor-not-allowed opacity-50" : "cursor-pointer", fileLabelFocusRing)}
    >
      <RefreshCw aria-hidden="true" size={13} />
      Replace
      <input
        accept={accept}
        aria-describedby={describedBy}
        aria-label={object ? `Replace ${object}` : undefined}
        className="sr-only"
        disabled={isUploading}
        id={inputId}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            if (matchesAccept(file, accept)) {
              onFile(file);
            } else {
              onRejected?.();
            }
          }
          event.target.value = "";
        }}
        type="file"
      />
    </label>
  );
}

/** `object` names what is deleted ("Delete cover image"); the visible text stays the short verb. */
function Delete({ onClick, label = "Delete", object }: { onClick?: () => void; label?: string; object?: string }) {
  if (!onClick) {
    return null;
  }
  return (
    <Button aria-label={object ? `${label} ${object}` : undefined} className={mediaDangerActionClass} onClick={onClick}>
      <Trash2 aria-hidden="true" size={13} />
      {label}
    </Button>
  );
}

function OpenLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <a className={cn("w-fit max-w-full truncate rounded-cms px-0.5 text-ui text-cms-muted underline underline-offset-2 hover:text-cms-text", focusRing)} href={href} rel="noreferrer" target="_blank" aria-label={label}>
      {children}
    </a>
  );
}

/**
 * The refusal for a file that fails `accept`. `role="alert"` announces it when
 * it appears; controls also point their file input or Browse button at `id`
 * (`aria-describedby`), so it is read again on return to the control.
 */
function RejectedNote({ id, visible }: { id?: string; visible: boolean }) {
  if (!visible) {
    return null;
  }
  return (
    <p className="m-0 text-ui text-cms-danger" id={id} role="alert">
      That file type isn&apos;t accepted here.
    </p>
  );
}

/** Id for a control's `RejectedNote`, derived from its file input id. */
export function rejectedNoteId(inputId: string) {
  return `${inputId}-rejected`;
}

/**
 * Composable populated-asset tile: the square-left/details-right card the
 * single image, video, and file controls all share. Callers compose only
 * the pieces they need — `ImageCard` keeps `Caption` (alt text) and the
 * gallery keeps whole-card drag/keyboard via `Root`, while video/file use
 * `Icon` + `OpenLink` and no `Caption`.
 */
export const AssetTile = {
  Root,
  Preview,
  Icon,
  Details,
  Title,
  Meta,
  Caption,
  Actions,
  Replace,
  Delete,
  OpenLink,
  RejectedNote
};
