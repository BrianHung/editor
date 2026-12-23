import { type MediaAlign, type MediaWidth, mediaBlock, type FileAttrs } from "@editor-components/media";
import { acceptsMediaLink, isMedia, mediaPickerOf, mediaSourceOf, replaceMediaWith, selectedMediaOf, spansWidth, fileAttrsOf, imageAttrsOf } from "#internal";
import { type BlockWidth, blockWidth } from "@editor-components/extensions/block-width";
import { type CloseOptions, elementAnchor, useCommand, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { shallowEqual } from "@editor-components/react/utils";
import { NodeSelection, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatFileSize } from "@editor-components/extensions/files";
import { type MediaStatus, useMediaBlock } from "./use-media-block";
import { isDOMElement } from "@editor-components/core";

/**
 * The position of the media block drawn by `el`, if it is one. `posAtDOM` answers a position at or
 * just inside the block, depending on how its node view lays out its content, so the block is the
 * node that draws `el` just before, at or two before it.
 */
function posOf(view: EditorView, el: Element): number | null {
  let at: number;
  try {
    at = view.posAtDOM(el, 0);
  } catch {
    // posAtDOM throws for an element the view hasn't mapped (one being drawn or already removed): no block.
    return null;
  }
  for (const pos of [at - 1, at, at - 2]) if (pos >= 0 && view.nodeDOM(pos) === el) return pos;
  return null;
}

/** Select the block at `pos` whole, unless it is. */
export function selectBlock(view: EditorView, pos: number) {
  const { selection } = view.state;
  if (!(selection instanceof NodeSelection && selection.from === pos)) view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
}

/** What a toolbar is positioned against: the block's frame, or the block. */
const frameOf = (dom: unknown) => (isDOMElement(dom) ? (dom.querySelector("[data-slot=media-frame]") ?? dom) : null);

/** The frame of the block at `pos` as an anchor, found again each time it is measured. */
const useFrameAnchor = (view: EditorView | null, pos: number | null) =>
  useMemo(() => (view && pos !== null ? elementAnchor(() => frameOf(view.isDestroyed ? null : view.nodeDOM(pos)), view.dom) : null), [view, pos]);

/** How long the pointer may be off a block, on its way to the toolbar, before the toolbar goes. */
const HOVER_GRACE = 150;

/**
 * The media block under the pointer, and props for a toolbar over it that keep it while the pointer
 * is on the toolbar instead.
 */
function useHoveredMedia(view: EditorView | null) {
  const [hovered, setHovered] = useState<Element | null>(null);
  const leave = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stay = useCallback(() => clearTimeout(leave.current), []);
  const go = useCallback(() => {
    clearTimeout(leave.current);
    leave.current = setTimeout(() => setHovered(null), HOVER_GRACE);
  }, []);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom?.ownerDocument.defaultView?.matchMedia?.("(hover: hover)").matches) return;
    const over = (event: PointerEvent) => {
      const block = isDOMElement(event.target) ? event.target.closest("[data-slot=media-block]") : null;
      if (block && dom.contains(block)) {
        stay();
        setHovered(block);
      } else go();
    };
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerleave", go);
    return () => {
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerleave", go);
      clearTimeout(leave.current);
    };
  }, [view, stay, go]);
  return { hovered: hovered?.isConnected ? hovered : null, popupProps: { onPointerEnter: stay, onPointerLeave: go } };
}

/** The media block a toolbar is for, and what can be done to it. */
export interface UseMediaToolbar {
  /** A media block with a source is selected whole, or under the pointer, and its picker isn't open. */
  open: boolean;
  /** It is selected whole, so the toolbar can be reached from the keyboard. */
  selected: boolean;
  /** It is under the pointer: show the toolbar even while the editor hasn't focus. */
  hovered: boolean;
  /** Its node type: `"image"`, `"video"`, `"embed"`. */
  type: string | null;
  /** Its position. */
  pos: number | null;
  /** Its source: an image's or video's `src`, an embed's `url`. */
  src: string;
  /** Where it sits in the column, when it is narrower: `start`, `center` or `end`. */
  align: MediaAlign;
  /** Its width in CSS pixels or as a share of the column (`"100%"` fills it), or `null` for its default. */
  width: MediaWidth;
  /** How far past the text column it reaches on a page (`wide`, `full`), or `null` in the column. */
  blockWidth: BlockWidth | null;
  /** It has a caption, or the cursor is in one. */
  captioned: boolean;
  /** Align it; one that spans its column (or reaches past it) gets its own width back. */
  setAlign: (align: MediaAlign) => void;
  /** Size it to a share of the column (`0.5`) in pixels, or its default width with `null`. It goes back in the column. */
  setSize: (share: number | null) => void;
  /** Set its width as stored (`"100%"` fills the column), back in the column. */
  setWidth: (width: MediaWidth) => void;
  /**
   * Let it reach past the text column, on a page (`wide`, `full`), or put it back with `null`
   * (`blockWidth.set`). Only a block at the top of the document can.
   */
  setBlockWidth: (width: BlockWidth | null) => void;
  /** Go to the caption, or from it back to the block. */
  toggleCaption: () => void;
  /** Open its picker, for another source. */
  replace: () => void;
  remove: () => void;
  /** Its frame, to position a toolbar against (Base UI's `anchor`). */
  anchor: VirtualAnchor | null;
  /** Spread on the toolbar's popup: the pointer moving onto it keeps it open. */
  popupProps: { onPointerEnter: () => void; onPointerLeave: () => void };
}

/** Options for `useMediaToolbar` and `useMediaPicker`. */
export interface UseMediaOptions {
  /** Only blocks of these types (`["image"]`). By default every media block. */
  types?: readonly string[] | undefined;
}

/**
 * The media block in the nearest `<Editor.Root>` that a toolbar is for: the one selected whole, or
 * else the one under the pointer. Pass `types` for a toolbar of only some kinds.
 */
export function useMediaToolbar({ types }: UseMediaOptions = {}): UseMediaToolbar {
  const view = useEditorView();
  const run = useCommand();
  const { hovered, popupProps } = useHoveredMedia(view);
  const select = useCallback(
    (state: Parameters<typeof selectedMediaOf>[0]) => {
      const found = selectedMediaOf(state, types);
      const isSelected = !!found && !found.inCaption;
      let pos = isSelected ? found.pos : null;
      if (pos === null && hovered && view) pos = posOf(view, hovered);
      const node = pos === null ? null : state.doc.nodeAt(pos);
      if (pos === null || !isMedia(state, node) || (types && !types.includes(node.type.name))) return null;
      const src = mediaSourceOf(state, node);
      if (!src || mediaPickerOf(state) === pos) return null;
      const inCaption = !!found?.inCaption && found.pos === pos;
      return {
        pos,
        selected: isSelected,
        hovered: !!hovered && !!view && view.nodeDOM(pos) === hovered,
        type: node.type.name,
        src,
        align: mediaBlock.attrsOf(node).align,
        width: mediaBlock.attrsOf(node).width,
        blockWidth: blockWidth.widthOf(node),
        captioned: inCaption || node.content.size > 0,
        inCaption,
      };
    },
    [types, hovered, view],
  );
  const block = useEditorState(select, shallowEqual);
  const pos = block?.pos ?? null;
  return {
    open: !!block,
    selected: !!block?.selected,
    hovered: !!block?.hovered,
    type: block?.type ?? null,
    pos,
    src: block?.src ?? "",
    align: block?.align ?? "center",
    width: block?.width ?? null,
    blockWidth: block?.blockWidth ?? null,
    captioned: !!block?.captioned,
    // Aligned, a block that spanned its column or reached past it takes its own width again.
    setAlign: useCallback(
      (align: MediaAlign) => {
        const node = pos === null || !view ? null : view.state.doc.nodeAt(pos);
        if (pos !== null && node) run(mediaBlock.setAttrs(spansWidth(node.attrs) ? { align, width: null, layout: null } : { align }, { pos }));
      },
      [run, view, pos],
    ),
    setSize: useCallback(
      (share: number | null) => {
        if (pos === null || !view) return;
        const dom = view.nodeDOM(pos);
        const column = isDOMElement(dom) ? dom.clientWidth : 0;
        // A size of its own puts a block that reached past the column back in it.
        run(mediaBlock.setAttrs({ width: share === null || !column ? null : Math.round(column * share), layout: null }, { pos }));
      },
      [run, view, pos],
    ),
    setWidth: useCallback((width: MediaWidth) => pos !== null && run(mediaBlock.setAttrs({ width, layout: null }, { pos })), [run, pos]),
    setBlockWidth: useCallback((width: BlockWidth | null) => pos !== null && run(blockWidth.set(width, pos)), [run, pos]),
    toggleCaption: useCallback(() => {
      if (pos === null || !view) return;
      if (block?.inCaption) selectBlock(view, pos);
      else run(mediaBlock.editCaptionAt(pos));
    }, [run, view, pos, block?.inCaption]),
    // The picker takes focus, not the text.
    replace: useCallback(() => pos !== null && view && mediaBlock.openPickerAt(pos)(view.state, view.dispatch), [view, pos]),
    remove: useCallback(() => pos !== null && run(mediaBlock.removeAt(pos)), [run, pos]),
    anchor: useFrameAnchor(view, pos),
    popupProps,
  };
}

/** The open media picker, where an empty block (or one being replaced) takes its source. */
export interface UseMediaPicker {
  open: boolean;
  /** The block's node type: `"image"`, `"video"`, `"embed"`. */
  type: string | null;
  /** The block's position. */
  pos: number | null;
  /** The block already has a source, which the choice replaces. */
  replacing: boolean;
  /** Its source now, to start a link field from. */
  src: string;
  /** Whether a link would go in: the block takes it, or another kind of block claims it. */
  accepts: (url: string) => boolean;
  /**
   * Use a link as the block's source, with any other attributes (`{ alt }`), and close. Returns
   * false, changing nothing, when no block takes it.
   */
  submit: (url: string, attrs?: Record<string, unknown>) => boolean;
  /** Upload a file as the block's source (with its `upload`), showing it meanwhile, and close. */
  upload: (file: File, attrs?: Record<string, unknown>) => void;
  /** Close. The text gets focus back unless `focus` is false (a click went elsewhere). */
  close: (options?: CloseOptions) => void;
  /** The block, to position the picker against. */
  anchor: VirtualAnchor | null;
}

/** The media picker open in the nearest `<Editor.Root>`; `types` limits it to some kinds. It has no style of its own: put fields of your own in a popover while `open`. */
export function useMediaPicker({ types }: UseMediaOptions = {}): UseMediaPicker {
  const view = useEditorView();
  const picker = useEditorState(
    useCallback(
      (state: Parameters<typeof mediaPickerOf>[0]) => {
        const pos = mediaPickerOf(state);
        const node = pos === null ? null : state.doc.nodeAt(pos);
        if (pos === null || !isMedia(state, node) || (types && !types.includes(node.type.name))) return null;
        return { pos, type: node.type.name, src: mediaSourceOf(state, node) };
      },
      [types],
    ),
    shallowEqual,
  );
  const pos = picker?.pos ?? null;
  const close = useCallback(
    ({ focus = true }: CloseOptions = {}) => {
      if (!view) return;
      mediaBlock.closePicker(view.state, view.dispatch);
      if (focus) view.focus();
    },
    [view],
  );
  return {
    open: pos !== null,
    type: picker?.type ?? null,
    pos,
    replacing: !!picker?.src,
    src: picker?.src ?? "",
    accepts: useCallback((url: string) => !!view && pos !== null && acceptsMediaLink(view.state, url, pos), [view, pos]),
    submit: useCallback(
      (url: string, attrs?: Record<string, unknown>) => {
        if (!view || pos === null) return false;
        const done = mediaBlock.setLink(url, { attrs, pos })(view.state, view.dispatch);
        if (done) view.focus();
        return done;
      },
      [view, pos],
    ),
    upload: useCallback(
      (file: File, attrs?: Record<string, unknown>) => {
        if (!view || pos === null) return;
        selectBlock(view, pos);
        close();
        void replaceMediaWith(view, file, pos, attrs);
      },
      [view, pos, close],
    ),
    close,
    anchor: useFrameAnchor(view, pos),
  };
}

const VIDEO = ["video"] as const;

export type UseVideoToolbar = UseMediaToolbar;
/** The video selected whole, or under the pointer, in the nearest `<Editor.Root>`, to build a video toolbar from. */
export const useVideoToolbar = (): UseVideoToolbar => useMediaToolbar({ types: VIDEO });

export type UseVideoPicker = UseMediaPicker;
/** The video picker open in the nearest `<Editor.Root>`: Upload or a link. A video site's link makes an embed, with `embed`. */
export const useVideoPicker = (): UseVideoPicker => useMediaPicker({ types: VIDEO });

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
  if (!mediaBlock.isSafeSrc(src)) return;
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
  const attrs = fileAttrsOf(block.node);
  const run = useCallback(
    (fn: (view: EditorView, pos: number) => void) => {
      if (view && !view.isDestroyed) fn(view, getPos());
    },
    [view, getPos],
  );
  return {
    ...attrs,
    status: block.status,
    sizeLabel: formatFileSize(attrs.size),
    progress: block.progress,
    href: block.status === "ready" && mediaBlock.isSafeSrc(attrs.src) ? attrs.src : undefined,
    editable: block.editable,
    pickerOpen: block.pickerOpen,
    canRetry: block.canRetry,
    retry: block.retry,
    download: useCallback(() => view && downloadFile(attrs.src, attrs.name, view.dom.ownerDocument), [view, attrs.src, attrs.name]),
    rename: useCallback((name: string) => run((view, pos) => mediaBlock.setAttrs({ name }, { pos, name: "file" })(view.state, view.dispatch)), [run]),
    // The picker takes focus, not the text.
    replace: useCallback(() => run((view, pos) => mediaBlock.openPickerAt(pos)(view.state, view.dispatch)), [run]),
    remove: block.remove,
  };
}

const FILE = ["file"] as const;

export type UseFilePicker = UseMediaPicker;
/** The file picker open in the nearest `<Editor.Root>`: Upload, or a link to the file. */
export const useFilePicker = (): UseFilePicker => useMediaPicker({ types: FILE });

const IMAGE = ["image"] as const;

/** The alt text of the image at `pos`, or null when there is none there. */
function altAt(state: EditorState, pos: number | null): string | null {
  const node = pos === null ? null : state.doc.nodeAt(pos);
  return node ? imageAttrsOf(node).alt : null;
}

/** The image a toolbar is for, and what can be done to it: the media toolbar, with alt text. */
export interface UseImageToolbar extends UseMediaToolbar {
  /** Its text alternative: `null` until written, `""` for a decorative image. */
  alt: string | null;
  /** Its text alternative; `""` marks it decorative. Keeps the image selected. */
  setAlt: (alt: string) => void;
}

/** The image selected whole, or under the pointer, in the nearest `<Editor.Root>`, to build an image toolbar from. */
export function useImageToolbar(): UseImageToolbar {
  const view = useEditorView();
  const toolbar = useMediaToolbar({ types: IMAGE });
  const { pos } = toolbar;
  const alt = useEditorState((state) => altAt(state, pos));
  return {
    ...toolbar,
    alt,
    setAlt: useCallback(
      (alt: string) => {
        if (pos === null || !view) return;
        // The same alt is no edit, so no undo step.
        mediaBlock.setAttrs({ alt }, { pos, name: "image" })(view.state, view.dispatch);
        selectBlock(view, pos);
        view.focus();
      },
      [view, pos],
    ),
  };
}

/** The open image picker: the media picker, with the alt text the image has. */
export interface UseImagePicker extends UseMediaPicker {
  /** The alt text the image has, to start the field from. */
  alt: string | null;
}

/** The image picker open in the nearest `<Editor.Root>`. It has no style of its own: put your own fields in a popover while `open`. */
export function useImagePicker(): UseImagePicker {
  const picker = useMediaPicker({ types: IMAGE });
  const { pos } = picker;
  const alt = useEditorState((state) => altAt(state, pos));
  return { ...picker, alt };
}
