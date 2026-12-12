import type { ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { DownloadIcon, LockIcon, XIcon } from "@phosphor-icons/react";
import type { ImageValue } from "../../cms/types";
import { AssetTile } from "./asset-tile";
import { BareIconButton } from "./bare-icon-button";
import { fileNameFromImage, imageMetaLine, type NaturalSize } from "./file-utils";
import { FormField } from "./form-field";
import { Input } from "./input";
import { PopoverFooter, PopoverHeader, PopoverPopup } from "./popover";
import { buttonVariants } from "./styles";

type ImageDetailsProps = {
  image: ImageValue;
  naturalSize?: NaturalSize | null;
  showAltText?: boolean;
  readOnly?: boolean;
  onAltChange?: (alt: string) => void;
};

/** The menu's body (Figma GalleryField / Details): the meta line, then the alt text field. */
export function ImageDetails({ image, naturalSize, readOnly, onAltChange, showAltText = true }: ImageDetailsProps) {
  const meta = imageMetaLine(image, naturalSize);
  return (
    <div className="grid gap-3 px-3 pb-3 pt-2">
      {meta ? <p className="m-0 text-ui text-cms-subtle">{meta}</p> : null}
      {showAltText ? <FormField
        description="Describes the image for screen readers."
        // The file name keeps every image's alt field uniquely named.
        label={<>Alt text<span className="sr-only"> for {fileNameFromImage(image)}</span></>}
      >
        {readOnly ? (
          <Input className="text-cms-muted" readOnly trailing={<LockIcon aria-hidden="true" className="shrink-0 text-cms-subtle" size={12} />} value={image.alt ?? ""} />
        ) : (
          <Input data-asset-alt-text onChange={(event) => onAltChange?.(event.target.value)} placeholder="Describe the image" value={image.alt ?? ""} />
        )}
      </FormField> : null}
    </div>
  );
}

type ImageMenuPopupProps = ImageDetailsProps & {
  accept?: string;
  isUploading?: boolean;
  libraryPicker?: ReactNode;
  /** What Replace, Download and Delete act on, e.g. "image 2 of 5". */
  object: string;
  /** Per-image replace; omitted in read-only mode. */
  onReplace?: (file: File) => void;
  onRejected?: () => void;
  onDelete?: () => void;
  /** Id for the replace file input; required with `onReplace`. */
  replaceInputId?: string;
  /** The control's `RejectedNote` id while a refused file is shown. */
  rejectedNoteId?: string;
};

/**
 * The image menu (Figma GalleryField / Menu): a popover with the file name,
 * `ImageDetails`, and Replace, Download and Delete. Read-only keeps Download.
 * Render it inside a `Popover.Root` whose trigger is the image's menu button.
 */
export function ImageMenuPopup({ accept, image, isUploading, libraryPicker, naturalSize, object, onAltChange, onDelete, onRejected, onReplace, readOnly, rejectedNoteId, replaceInputId, showAltText }: ImageMenuPopupProps) {
  const fileName = fileNameFromImage(image);
  const download = (
    <a aria-label={`Download ${object}`} className={buttonVariants({ variant: "normal" })} download={fileName} href={image.src} rel="noreferrer" target="_blank">
      <DownloadIcon aria-hidden="true" size={13} />
      Download
    </a>
  );
  const canReplace = !readOnly && Boolean(onReplace && replaceInputId);
  const canDelete = !readOnly && Boolean(onDelete);

  return (
    <PopoverPopup align="start" collisionPadding={8}>
      <PopoverHeader
        end={
          <Popover.Close aria-label="Close" render={<BareIconButton />}>
            <XIcon aria-hidden="true" size={14} />
          </Popover.Close>
        }
        title={fileName}
      />
      <ImageDetails image={image} naturalSize={naturalSize} onAltChange={onAltChange} readOnly={readOnly} showAltText={showAltText} />
      {!readOnly && libraryPicker ? <div className="px-2 pb-2">{libraryPicker}</div> : null}
      <PopoverFooter
        end={canDelete ? <AssetTile.Delete object={object} onClick={onDelete} /> : readOnly ? download : null}
        start={
          readOnly ? null : (
            <>
              {canReplace ? (
                <AssetTile.Replace
                  accept={accept}
                  describedBy={rejectedNoteId}
                  inputId={replaceInputId as string}
                  isUploading={isUploading}
                  object={object}
                  onFile={(file) => onReplace?.(file)}
                  onRejected={onRejected}
                />
              ) : null}
              {download}
            </>
          )
        }
      />
    </PopoverPopup>
  );
}
