import {
  acceptsMediaLink,
  closeMediaPicker,
  editMediaCaption,
  isMedia,
  type MediaAlign,
  type MediaWidth,
  mediaPicker,
  mediaSource,
  openMediaPicker,
  removeMedia,
  replaceMedia,
  selectedMedia,
  setMediaAttrs,
  setMediaLink,
  spansWidth,
} from "@editor-components/media";
import { type BlockWidth, isBlockWidth, setBlockWidth } from "@editor-components/core";
import { elementAnchor, shallowEqual, useCommand, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** The position of the media block drawn by `el`, if it is one. */
function posOf(view: EditorView, el: Element): number | null {
  let at: number;
  try {
    at = view.posAtDOM(el, 0);
  } catch {
    return null;
  }
  for (const pos of [at - 1, at, at - 2]) if (pos >= 0 && view.nodeDOM(pos) === el) return pos;
  return null;
}

/** What a toolbar is positioned against: the block's frame, or the block. */
const frameOf = (dom: unknown) => (dom instanceof Element ? (dom.querySelector("[data-slot=media-frame],[data-slot=bookmark-card]") ?? dom) : null);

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
    if (!dom || !window.matchMedia?.("(hover: hover)").matches) return;
    const over = (event: PointerEvent) => {
      const block = event.target instanceof Element ? event.target.closest("[data-media]") : null;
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
  /** Its node type: `"image_block"`, `"video"`, `"embed"`. */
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
  layout: BlockWidth | null;
  /** It has a caption, or the cursor is in one. */
  caption: boolean;
  /** Align it; one that spans its column (or reaches past it) gets its own width back. */
  setAlign: (align: MediaAlign) => void;
  /** Size it to a share of the column (`0.5`) in pixels, or its default width with `null`. It goes back in the column. */
  setSize: (share: number | null) => void;
  /** Set its width as stored (`"100%"` fills the column), back in the column. */
  setWidth: (width: MediaWidth) => void;
  /**
   * Let it reach past the text column, on a page (`wide`, `full`), or put it back with `null`
   * (`setBlockWidth`). Only a block at the top of the document can.
   */
  setLayout: (layout: BlockWidth | null) => void;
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

/**
 * The media block in the nearest `<Editor.Root>` that a toolbar is for: the one selected whole, or
 * else the one under the pointer. Pass `types` for a toolbar of only some kinds (`["image_block"]`).
 */
export function useMediaToolbar(types?: readonly string[]): UseMediaToolbar {
  const view = useEditorView();
  const run = useCommand();
  const { hovered, popupProps } = useHoveredMedia(view);
  const select = useCallback(
    (state: Parameters<typeof selectedMedia>[0]) => {
      const found = selectedMedia(state, types);
      const isSelected = !!found && !found.inCaption;
      let pos = isSelected ? found.pos : null;
      if (pos === null && hovered && view) pos = posOf(view, hovered);
      const node = pos === null ? null : state.doc.nodeAt(pos);
      if (pos === null || !isMedia(state, node) || (types && !types.includes(node.type.name))) return null;
      const src = mediaSource(state, node);
      if (!src || mediaPicker(state) === pos) return null;
      const inCaption = !!found?.inCaption && found.pos === pos;
      return {
        pos,
        selected: isSelected,
        hovered: !!hovered && !!view && view.nodeDOM(pos) === hovered,
        type: node.type.name,
        src,
        align: node.attrs.align as MediaAlign,
        width: node.attrs.width as MediaWidth,
        layout: isBlockWidth(node.attrs.layout) ? node.attrs.layout : null,
        caption: inCaption || node.content.size > 0,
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
    layout: block?.layout ?? null,
    caption: !!block?.caption,
    // Aligned, a block that spanned its column or reached past it takes its own width again.
    setAlign: useCallback(
      (align: MediaAlign) => {
        const node = pos === null || !view ? null : view.state.doc.nodeAt(pos);
        if (pos !== null && node) run(setMediaAttrs(pos, spansWidth(node.attrs) ? { align, width: null, layout: null } : { align }));
      },
      [run, view, pos],
    ),
    setSize: useCallback(
      (share: number | null) => {
        if (pos === null || !view) return;
        const column = (view.nodeDOM(pos) as HTMLElement | null)?.clientWidth ?? 0;
        // A size of its own puts a block that reached past the column back in it.
        run(setMediaAttrs(pos, { width: share === null || !column ? null : Math.round(column * share), layout: null }));
      },
      [run, view, pos],
    ),
    setWidth: useCallback((width: MediaWidth) => pos !== null && run(setMediaAttrs(pos, { width, layout: null })), [run, pos]),
    setLayout: useCallback((layout: BlockWidth | null) => pos !== null && run(setBlockWidth(pos, layout)), [run, pos]),
    toggleCaption: useCallback(() => {
      if (pos === null || !view) return;
      if (block?.inCaption) run((state, dispatch) => (dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, pos))), true));
      else run(editMediaCaption(pos));
    }, [run, view, pos, block?.inCaption]),
    // The picker takes focus, not the text.
    replace: useCallback(() => pos !== null && view && openMediaPicker(pos)(view.state, view.dispatch), [view, pos]),
    remove: useCallback(() => pos !== null && run(removeMedia(pos)), [run, pos]),
    anchor: useFrameAnchor(view, pos),
    popupProps,
  };
}

/** The open media picker, where an empty block (or one being replaced) takes its source. */
export interface UseMediaPicker {
  open: boolean;
  /** The block's node type: `"image_block"`, `"video"`, `"embed"`. */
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
  /** Close. The text gets focus back unless `focusText` is false (a click went elsewhere). */
  close: (focusText?: boolean) => void;
  /** The block, to position the picker against. */
  anchor: VirtualAnchor | null;
}

/** The media picker open in the nearest `<Editor.Root>`; `types` limits it to some kinds. It has no look: put fields of your own in a popover while `open`. */
export function useMediaPicker(types?: readonly string[]): UseMediaPicker {
  const view = useEditorView();
  const picker = useEditorState(
    useCallback(
      (state: Parameters<typeof mediaPicker>[0]) => {
        const pos = mediaPicker(state);
        const node = pos === null ? null : state.doc.nodeAt(pos);
        if (pos === null || !isMedia(state, node) || (types && !types.includes(node.type.name))) return null;
        return { pos, type: node.type.name, src: mediaSource(state, node) };
      },
      [types],
    ),
    shallowEqual,
  );
  const pos = picker?.pos ?? null;
  const close = useCallback(
    (focusText = true) => {
      if (!view) return;
      closeMediaPicker()(view.state, view.dispatch);
      if (focusText) view.focus();
    },
    [view],
  );
  return {
    open: pos !== null,
    type: picker?.type ?? null,
    pos,
    replacing: !!picker?.src,
    src: picker?.src ?? "",
    accepts: useCallback((url: string) => !!view && pos !== null && acceptsMediaLink(view.state, pos, url), [view, pos]),
    submit: useCallback(
      (url: string, attrs?: Record<string, unknown>) => {
        if (!view || pos === null) return false;
        const done = setMediaLink(pos, url, attrs)(view.state, view.dispatch);
        if (done) view.focus();
        return done;
      },
      [view, pos],
    ),
    upload: useCallback(
      (file: File, attrs?: Record<string, unknown>) => {
        if (!view || pos === null) return;
        const tr = view.state.tr;
        for (const [name, value] of Object.entries(attrs ?? {})) if (value !== undefined) tr.setNodeAttribute(pos, name, value);
        view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
        close();
        void replaceMedia(view, pos, file);
      },
      [view, pos, close],
    ),
    close,
    anchor: useFrameAnchor(view, pos),
  };
}
