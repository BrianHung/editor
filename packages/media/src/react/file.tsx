import { defineNodeComponents, type NodeViewComponentProps } from "@editor-components/react";
import { type ComponentType, forwardRef, type ReactNode, useContext } from "react";
import { Frame, Placeholder, Root } from "./block";
import { MediaLabels } from "./labels";
import { useFileBlock } from "./use-file";

/**
 * The row of a file block, inside its frame: with no file, a button that opens its picker; while it
 * uploads, its name and a `<progress>` (here) or "Uploading…" (on another peer); when that failed,
 * an alert and Retry; and with its file, a link with its name and size that downloads it.
 * `children` go after it: a menu of your own. Inside are `[data-slot=file-link]`, `file-name`,
 * `file-size`, `file-progress`, `file-error` and `file-retry`.
 */
export function FileRow({ children }: { children?: ReactNode }) {
  const file = useFileBlock();
  const labels = useContext(MediaLabels);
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
  if (file.status === "failed")
    return (
      <span data-slot="file-link">
        {name}
        <span data-slot="file-error" role="alert">
          {labels.failed}
        </span>
        <button type="button" data-slot="file-retry" disabled={!file.editable} onClick={file.retry}>
          {labels.retry}
        </button>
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
 * A file block, on `MediaBlock`'s parts: its `FileRow` in a frame. Unstyled (`content.css` draws the
 * icon before the name); `[data-media][data-file]` has the `MediaBlock.Root` attributes.
 */
export const FileView = forwardRef<HTMLElement, NodeViewComponentProps>(function FileView({ nodeProps, children: _, ...props }, ref) {
  return (
    <Root {...props} ref={ref} nodeProps={nodeProps} kind="data-file" fill>
      <Frame>
        <FileRow />
      </Frame>
    </Root>
  );
});

/**
 * File blocks drawn with React: `FileView`, or a view of your own (`component`) built on
 * `MediaBlock`'s parts, `FileRow` and `useFileBlock`. Add with `defineFile()`; build the picker from `useFilePicker`.
 */
export function defineFileViews({ component = FileView }: { component?: ComponentType<NodeViewComponentProps> } = {}) {
  return defineNodeComponents({ file: component });
}
