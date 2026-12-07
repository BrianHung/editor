import { type FileAttrs, fileAttrsOf, formatFileSize, isSafeMediaSrc, openMediaPicker, removeMedia, setMediaAttrs } from "@editor-components/media";
import { defineNodeComponent, type NodeViewComponentProps, useEditorView } from "@editor-components/react";
import { type ComponentType, forwardRef, type ReactNode, useCallback, useContext } from "react";
import { Frame, type MediaStatus, Placeholder, Root, useMediaBlockContext } from "./block";
import { type UseMediaPicker, useMediaPicker } from "./hooks";
import { MediaLabels } from "./labels";

/** A file block's node view, inside `MediaBlock.Root`: its file, where its upload is, and what can be done to it. */
export interface UseFileBlock extends FileAttrs {
  status: MediaStatus;
  /** Its size as people read it (`24.5 KB`), or empty when it isn't known. */
  sizeLabel: string;
  /** The share uploaded, 0 to 1, while it uploads here and the upload says; else null. */
  progress: number | null;
  /** Its address, when it is one a link may open; else undefined. */
  href: string | undefined;
  editable: boolean;
  /** Its picker is open. */
  pickerOpen: boolean;
  /** Upload the file that failed again. */
  retry: () => void;
  /** Download it, or open it in a new tab when its address is on another site. */
  download: () => void;
  /** Give it another name. */
  rename: (name: string) => void;
  /** Open its picker, for another file. */
  replace: () => void;
  remove: () => void;
}

/**
 * Download a file by its address with `name`; one on another site opens in a new tab, as browsers
 * only name downloads from their own site.
 */
export function downloadFile(src: string, name: string): void {
  if (!isSafeMediaSrc(src)) return;
  const link = document.createElement("a");
  link.href = src;
  link.download = name;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.click();
}

/** The file block a part is in (inside `MediaBlock.Root`), for a view of your own. */
export function useFileBlock(): UseFileBlock {
  const view = useEditorView();
  const block = useMediaBlockContext();
  const { getPos } = block;
  const attrs = fileAttrsOf(block.node);
  const run = useCallback(
    (fn: (pos: number) => void) => {
      if (view && !view.isDestroyed) fn(getPos());
    },
    [view, getPos],
  );
  return {
    ...attrs,
    status: block.status,
    sizeLabel: formatFileSize(attrs.size),
    progress: block.progress,
    href: block.status === "ready" && isSafeMediaSrc(attrs.src) ? attrs.src : undefined,
    editable: block.editable,
    pickerOpen: block.pickerOpen,
    retry: block.retry,
    download: useCallback(() => downloadFile(attrs.src, attrs.name), [attrs.src, attrs.name]),
    rename: useCallback((name: string) => run((pos) => setMediaAttrs({ name }, pos, "file")(view!.state, view!.dispatch)), [run, view]),
    // The picker takes focus, not the text.
    replace: useCallback(() => run((pos) => openMediaPicker(pos)(view!.state, view!.dispatch)), [run, view]),
    remove: useCallback(() => run((pos) => removeMedia(pos)(view!.state, view!.dispatch)), [run, view]),
  };
}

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
  return defineNodeComponent("file", component);
}

const FILE = ["file"] as const;

/** The file picker open in the nearest `<Editor.Root>`: Upload, or a link to the file. */
export const useFilePicker = (): UseMediaPicker => useMediaPicker(FILE);
