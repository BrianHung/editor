import { FAILED_ATTR, openMediaPicker, PREVIEW_ATTR, PROGRESS_ATTR, removeMedia, retryMediaUpload } from "@editor-components/media";
import { MediaBlock, useMediaPicker } from "@editor-components/media/react";
import { type NodeViewComponentProps, useEditable, useEditorView } from "@editor-components/react";
import { createContext, forwardRef, type ReactNode, useCallback, useContext } from "react";
import { type FileAttrs, formatFileSize, setFileAttrs } from "@editor-components/file";
import { isSafeMediaSrc } from "@editor-components/media";

/** The words a file block shows. */
export interface FileLabels {
  /** A block with no file yet: the button that opens its picker. */
  addFile: string;
  /** A block uploading its file. */
  uploading: string;
  /** A block whose file didn't upload. */
  failed: string;
  /** The button that uploads it again. */
  retry: string;
}

/** The English labels. */
export const defaultFileLabels: FileLabels = { addFile: "Upload or embed a file", uploading: "Uploading", failed: "Upload failed", retry: "Retry" };

/** Other words for a file block: wrap the editor in `<FileLabels.Provider value={…}>`. */
export const FileLabels = createContext<FileLabels>(defaultFileLabels);

/** Where a file block is: waiting for a file, uploading one, failed to, or there. */
export type FileStatus = "empty" | "uploading" | "failed" | "ready";

/** The attributes the media plugin puts on a block uploading its file, which its view gets as props. */
export interface FileUploadProps {
  [PREVIEW_ATTR]?: string;
  [PROGRESS_ATTR]?: string;
  [FAILED_ATTR]?: string;
  "data-media-uploading"?: string;
}

/** A file block's node view: its file, where its upload is, and what can be done to it. */
export interface UseFileBlock extends FileAttrs {
  status: FileStatus;
  /** Its size as people read it (`24.5 KB`), or empty when it isn't known. */
  sizeLabel: string;
  /** The share uploaded, 0 to 1, while it uploads and the upload says; else null. */
  progress: number | null;
  /** Its address, when it is one a link may open; else undefined. */
  href: string | undefined;
  labels: FileLabels;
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

/** The behaviour of a file block's node view, for a view of your own: pass its `nodeProps`, and the upload's props it was given. */
export function useFileBlock({ node, getPos }: Pick<NodeViewComponentProps["nodeProps"], "node" | "getPos">, props: FileUploadProps = {}): UseFileBlock {
  const view = useEditorView();
  const editable = useEditable();
  const labels = useContext(FileLabels);
  const picker = useMediaPicker(FILE);
  const attrs = node.attrs as FileAttrs;
  const uploading = props["data-media-uploading"] !== undefined;
  const failed = props[FAILED_ATTR] !== undefined;
  const status: FileStatus = failed ? "failed" : uploading ? "uploading" : attrs.src ? "ready" : "empty";
  const progress = uploading && props[PROGRESS_ATTR] !== undefined ? Number(props[PROGRESS_ATTR]) : null;
  const run = useCallback(
    (fn: (pos: number) => void) => {
      if (view && !view.isDestroyed) fn(getPos());
    },
    [view, getPos],
  );
  return {
    ...attrs,
    status,
    sizeLabel: formatFileSize(attrs.size),
    progress,
    href: status === "ready" && isSafeMediaSrc(attrs.src) ? attrs.src : undefined,
    labels,
    editable,
    pickerOpen: picker.open && picker.pos === getPos(),
    retry: useCallback(() => run((pos) => void retryMediaUpload(view!, pos)), [run, view]),
    download: useCallback(() => downloadFile(attrs.src, attrs.name), [attrs.src, attrs.name]),
    rename: useCallback((name: string) => run((pos) => setFileAttrs(pos, { name })(view!.state, view!.dispatch)), [run, view]),
    // The picker takes focus, not the text.
    replace: useCallback(() => run((pos) => openMediaPicker(pos)(view!.state, view!.dispatch)), [run, view]),
    remove: useCallback(() => run((pos) => removeMedia(pos)(view!.state, view!.dispatch)), [run, view]),
  };
}

const FILE = ["file"] as const;

type Props = NodeViewComponentProps & FileUploadProps & { "data-placeholder"?: string };

/**
 * A file block, on `MediaBlock`'s parts: a link with the file's name and size that downloads it
 * (or opens it in a new tab); while it uploads, its name and a `<progress>`; when that failed, a
 * Retry button; and with no file, a button that opens its picker. Unstyled (`content.css` draws
 * the icon before the name); `[data-media][data-file]` has the `MediaBlock.Root` attributes and `data-status`, and
 * inside are `[data-slot=file-link]`, `file-name`, `file-size`, `file-progress`, `file-error` and
 * `file-retry`.
 */
export const FileView = forwardRef<HTMLElement, Props>(function FileView({ nodeProps, children: _, ...props }, ref) {
  const file = useFileBlock(nodeProps, props);
  return (
    <MediaBlock.Root {...props} ref={ref} nodeProps={nodeProps} kind="data-file" fill data-status={file.status}>
      <MediaBlock.Frame>
        {file.status === "empty" ? <MediaBlock.Placeholder>{file.labels.addFile}</MediaBlock.Placeholder> : <FileRow file={file} />}
      </MediaBlock.Frame>
    </MediaBlock.Root>
  );
});

/**
 * The row of a file block with a file: its link, or its name with the upload's progress or failure.
 * `children` go after it, inside the frame: a menu of your own.
 */
export function FileRow({ file, children }: { file: UseFileBlock; children?: ReactNode }) {
  const name = <span data-slot="file-name">{file.name}</span>;
  if (file.status === "uploading")
    return (
      <span data-slot="file-link">
        {name}
        <progress data-slot="file-progress" aria-label={`${file.labels.uploading} ${file.name}`} max={1} value={file.progress ?? undefined} />
        {children}
      </span>
    );
  if (file.status === "failed")
    return (
      <span data-slot="file-link">
        {name}
        <span data-slot="file-error" role="alert">
          {file.labels.failed}
        </span>
        <button type="button" data-slot="file-retry" disabled={!file.editable} onClick={file.retry}>
          {file.labels.retry}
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
