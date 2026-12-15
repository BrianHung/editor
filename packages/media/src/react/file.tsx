import { defineNodeComponents, type NodeViewComponentProps } from "@editor-components/react";
import { type ComponentType, forwardRef, type ReactNode } from "react";
import { Frame, Placeholder, Root } from "./block";
import { useMediaLabels } from "./labels";
import { useFileBlock } from "./use-file";

/** Props for `MediaBlock.FileRow`. */
export interface FileRowProps {
  /** What follows the row: a menu of your own, say. */
  children?: ReactNode;
}

/**
 * The row of a file block: its picker's button, its upload's `[data-slot=file-progress]` and
 * failure, or a link that downloads it, with `children` after it.
 */
export function FileRow({ children }: FileRowProps) {
  const file = useFileBlock();
  const labels = useMediaLabels();
  const name = <span data-slot="file-name">{file.name}</span>;
  if (file.status === "empty") return <Placeholder>{labels.addFile}</Placeholder>;
  if (file.status === "uploading")
    return (
      <span data-slot="file-link" role="status">
        {name}
        <progress data-slot="file-progress" aria-label={`${labels.uploading} ${file.name}`} max={1} value={file.progress ?? undefined} />
        {children}
      </span>
    );
  if (file.status === "failed" || file.status === "stale")
    return (
      <span data-slot="file-link" data-state={file.status}>
        {name}
        <span data-slot="file-error" role="alert">
          {file.status === "stale" ? labels.stale : labels.failed}
        </span>
        {file.canRetry ? (
          <button type="button" data-slot="file-retry" disabled={!file.editable} onClick={file.retry}>
            {labels.retry}
          </button>
        ) : (
          <button type="button" data-slot="file-remove" disabled={!file.editable} onClick={file.remove}>
            {labels.remove}
          </button>
        )}
        {children}
      </span>
    );
  return (
    <>
      <a data-slot="file-link" href={file.href} download={file.name} target="_blank" rel="noopener noreferrer" draggable={false}>
        {name}
        {file.sizeLabel && <span data-slot="file-size">{file.sizeLabel}</span>}
      </a>
      {children}
    </>
  );
}

/**
 * A file block, on `MediaBlock`'s parts: its `MediaBlock.FileRow` in a frame. Unstyled (`@editor-components/media/styles.css` draws the
 * icon before the name); `[data-slot=media-block][data-node=file]` has the `MediaBlock.Root` attributes.
 */
export const FileView = forwardRef<HTMLElement, NodeViewComponentProps>(function FileView({ nodeProps: _, children: __, ...props }, ref) {
  return (
    <Root {...props} ref={ref} fill>
      <Frame>
        <FileRow />
      </Frame>
    </Root>
  );
});

/**
 * File blocks drawn with React: `FileView`, or a view of your own (`component`) built on
 * `MediaBlock`'s parts (`MediaBlock.FileRow` among them) and `useFileBlock`. Add with `defineFile()`; build the picker from `useFilePicker`.
 */
export function defineFileViews({ component = FileView }: { component?: ComponentType<NodeViewComponentProps> } = {}) {
  return defineNodeComponents({ file: component });
}
