import { nodeComponents, union } from "@editor-components/core";
import { file as baseFile, type MediaFileOptions } from "@editor-components/media";
import { useRender } from "@base-ui/react/use-render";
import type { NodeViewComponentProps } from "@editor-components/react";
import { forwardRef } from "react";
import { Frame, Placeholder, Root } from "./block";
import { useMediaLabels } from "./labels";
import { type UseFileBlock, useFileBlock } from "./use-file";
import type { MediaViewsOptions } from "./views";

/** Props for `MediaBlock.FileRow`; its `children` follow the row's link (a menu of your own, say), once there is a file. */
export type FileRowProps = useRender.ComponentProps<"div">;

/**
 * The row of a file block, `[data-slot=file-row]`: its picker's button, its upload's
 * `[data-slot=file-progress]` and failure, or a link that downloads it, with `children` after it.
 */
export const FileRow = forwardRef<HTMLDivElement, FileRowProps>(function FileRow({ children, render, ...props }, ref) {
  const file = useFileBlock();
  return useRender({
    render,
    ref,
    props: {
      "data-slot": "file-row",
      ...props,
      children: (
        <>
          <FileLink file={file} />
          {file.status !== "empty" && children}
        </>
      ),
    },
  });
});

function FileLink({ file }: { file: UseFileBlock }) {
  const labels = useMediaLabels();
  const name = <span data-slot="file-name">{file.name}</span>;
  if (file.status === "empty") return <Placeholder>{labels.addFile}</Placeholder>;
  if (file.status === "uploading")
    return (
      <span data-slot="file-link" role="status">
        {name}
        <progress data-slot="file-progress" aria-label={`${labels.uploading} ${file.name}`} max={1} value={file.progress ?? undefined} />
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
      </span>
    );
  return (
    <a data-slot="file-link" href={file.href} download={file.name} target="_blank" rel="noopener noreferrer" draggable={false}>
      {name}
      {file.sizeLabel && <span data-slot="file-size">{file.sizeLabel}</span>}
    </a>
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

/** `file()` from the root entry, drawn with React (`file.views`). */
export function file(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseFile(options), file.views(options));
}

/**
 * File blocks drawn with React: `FileView`, or a view of your own (`component`) built on
 * `MediaBlock`'s parts (`MediaBlock.FileRow` among them) and `useFileBlock`. Build the picker from `useFilePicker`.
 */
file.views = ({ component = FileView }: MediaViewsOptions = {}) => nodeComponents.of({ file: component });
