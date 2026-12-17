import { formatFileSize } from "@editor-components/extensions/files";
import { type FileAttrs, isSafeMediaSrc, openMediaPickerAt, setMediaAttrs } from "@editor-components/media";
import { useEditorView } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { useCallback } from "react";
import { type UseMediaPicker, useMediaPicker } from "./use-media";
import { type MediaStatus, useMediaBlock } from "./use-media-block";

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
  /** The file's upload, running or failed, is this peer's, so Retry has its file; elsewhere, Remove. */
  canRetry: boolean;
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
 * Download a file by its address with `name`, from `document` (the editor's); one on another site
 * opens in a new tab, as browsers only name downloads from their own site.
 */
function downloadFile(src: string, name: string, ownerDocument: Document): void {
  if (!isSafeMediaSrc(src)) return;
  const link = ownerDocument.createElement("a");
  link.href = src;
  link.download = name;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.click();
}

/** The file block a part is in (inside `MediaBlock.Root`), for a view of your own. */
export function useFileBlock(): UseFileBlock {
  const view = useEditorView();
  const block = useMediaBlock();
  const { getPos } = block;
  const attrs = block.node.attrs;
  const run = useCallback(
    (fn: (view: EditorView, pos: number) => void) => {
      if (view && !view.isDestroyed) fn(view, getPos());
    },
    [view, getPos],
  );
  return {
    src: attrs.src,
    name: attrs.name,
    size: attrs.size,
    mimeType: attrs.mimeType,
    upload: attrs.upload,
    status: block.status,
    sizeLabel: formatFileSize(attrs.size),
    progress: block.progress,
    href: block.status === "ready" && isSafeMediaSrc(attrs.src) ? attrs.src : undefined,
    editable: block.editable,
    pickerOpen: block.pickerOpen,
    canRetry: block.canRetry,
    retry: block.retry,
    download: useCallback(() => view && downloadFile(attrs.src, attrs.name, view.dom.ownerDocument), [view, attrs.src, attrs.name]),
    rename: useCallback((name: string) => run((view, pos) => setMediaAttrs({ name }, { pos, name: "file" })(view.state, view.dispatch)), [run]),
    // The picker takes focus, not the text.
    replace: useCallback(() => run((view, pos) => openMediaPickerAt(pos)(view.state, view.dispatch)), [run]),
    remove: block.remove,
  };
}

const FILE = ["file"] as const;

export type UseFilePicker = UseMediaPicker;
/** The file picker open in the nearest `<Editor.Root>`: Upload, or a link to the file. */
export const useFilePicker = (): UseFilePicker => useMediaPicker({ types: FILE });
