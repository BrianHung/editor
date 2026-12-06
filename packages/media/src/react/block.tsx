import {
  closeMediaPicker,
  type MediaAlign,
  type MediaWidth,
  mediaPicker,
  mediaWidthCSS,
  openMediaPicker,
  PREVIEW_ATTR,
  setMediaAttrs,
  spansWidth,
} from "@editor-components/media";
import { blockWidthAttrs } from "@editor-components/core";
import { type NodeViewComponentProps, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { useStopEvent } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  createContext,
  forwardRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/** The words a media block shows. */
export interface MediaLabels {
  /** An empty caption with the cursor in it. */
  caption: string;
  /** A block uploading its file, for screen readers. */
  uploading: string;
}

/** The English labels. */
export const defaultMediaLabels: MediaLabels = { caption: "Write a caption…", uploading: "Uploading" };

/** Other words for media blocks: wrap the editor in `<MediaLabels.Provider value={…}>`. */
export const MediaLabels = createContext<MediaLabels>(defaultMediaLabels);

/** The narrowest a dragged block gets by default, in CSS pixels. */
export const MIN_MEDIA_WIDTH = 64;
/** The shortest a frame with its own height gets, in CSS pixels. */
export const MIN_MEDIA_HEIGHT = 80;

/** A side a block is resized from: its width from `left` or `right`, its height from `bottom`. */
export type MediaResizeSide = "left" | "right" | "bottom";

/** Options for `useMediaBlock`. */
export interface UseMediaBlockOptions {
  /** The attribute that holds the block's source. Default `"src"`. */
  source?: string;
  /**
   * Without a width, the block is as wide as the column (a player, a page), rather than as wide as
   * its content (an image). Dragging it to the column's width then stores no width.
   */
  fill?: boolean;
  /** The narrowest a drag makes it. Default `MIN_MEDIA_WIDTH`. */
  minWidth?: number;
  /** The shortest a drag from the bottom makes it. Default `MIN_MEDIA_HEIGHT`. */
  minHeight?: number;
  /** The preview URL of a file uploading into it (the view's `PREVIEW_ATTR` prop), shown meanwhile. */
  preview?: string | null;
}

/** A media block's node view: its state, and the props for each of its parts. */
export interface UseMediaBlock {
  node: Node;
  getPos: () => number;
  /** Selected whole. */
  selected: boolean;
  /** The cursor is in its caption. */
  inCaption: boolean;
  /** Its picker is open. */
  pickerOpen: boolean;
  editable: boolean;
  /** No source yet: it shows a button that opens its picker. */
  empty: boolean;
  /** Its file is uploading: the file's preview URL, shown meanwhile. */
  preview: string | null;
  /** What it shows: the preview while uploading, else its source. */
  src: string;
  align: MediaAlign;
  /** Its width now, live while a handle is dragged: CSS pixels, a share of the column (`"100%"`), or null for its default. */
  width: MediaWidth;
  /** It spans its column (`width: "100%"`) or reaches past it (a `layout`): no width of its own to drag. */
  spans: boolean;
  /** Its height now, live while the bottom handle is dragged; null for its default. */
  height: number | null;
  /** The least width and height its handles give, in CSS pixels. */
  minWidth: number;
  minHeight: number;
  /** A handle is being dragged. */
  resizing: boolean;
  /** Something (a block, a file) is being dragged over the page. */
  dragging: boolean;
  /** Select the block whole. */
  select: () => void;
  /** Open or close its picker. */
  setPickerOpen: (open: boolean) => void;
  /** Start dragging a handle, from its `pointerdown`. */
  startResize: (side: MediaResizeSide) => (event: ReactPointerEvent<HTMLElement>) => void;
  /** Move a handle a step with the arrow keys (ten pixels, fifty with Shift), from its `keydown`. */
  resizeByKey: (side: MediaResizeSide) => (event: ReactKeyboardEvent<HTMLElement>) => void;
  /** The element the content is drawn in, which handles resize. */
  frameRef: Ref<HTMLDivElement>;
}

/** Whether something is being dragged over the page: frames give up the pointer meanwhile, so a block can be dropped over one. */
function useDragging(): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const start = () => setDragging(true);
    const end = () => setDragging(false);
    window.addEventListener("dragstart", start);
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    return () => {
      window.removeEventListener("dragstart", start);
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
    };
  }, []);
  // A drag that ends outside the window sends no dragend here: the next pointer move ends it.
  useEffect(() => {
    if (!dragging) return;
    const end = () => setDragging(false);
    window.addEventListener("pointermove", end);
    return () => window.removeEventListener("pointermove", end);
  }, [dragging]);
  return dragging;
}

/**
 * The behaviour of a media block's node view: whether it is selected, its caption, its picker, and
 * resizing by its handles (a centered block grows on both sides, so a side follows the pointer at
 * twice the pace). The view leaves events inside its frame to its own elements, except drags and
 * drops, which the editor handles, so a block dropped over a picture lands. `MediaBlock`'s parts are
 * built on it.
 */
export function useMediaBlock(
  { node, getPos }: Pick<NodeViewComponentProps["nodeProps"], "node" | "getPos">,
  { source = "src", fill = false, minWidth = MIN_MEDIA_WIDTH, minHeight = MIN_MEDIA_HEIGHT, preview = null }: UseMediaBlockOptions = {},
): UseMediaBlock {
  const view = useEditorView();
  const editable = useEditable();
  const dragging = useDragging();
  const selected = useEditorState((state) => state.selection instanceof NodeSelection && state.selection.from === getPos());
  const inCaption = useEditorState((state) => {
    const { $from } = state.selection;
    return $from.depth > 0 && $from.parent.type === node.type && $from.before() === getPos();
  });
  const pickerOpen = useEditorState((state) => mediaPicker(state) === getPos());

  const frame = useRef<HTMLDivElement | null>(null);
  const frameRef = useCallback((el: HTMLDivElement | null) => {
    frame.current = el;
  }, []);
  useStopEvent((_view, event) => {
    if (event.type.startsWith("drag") || event.type === "drop") return false;
    return !!frame.current && event.target instanceof globalThis.Node && frame.current.contains(event.target);
  });

  const [live, setLive] = useState<{ width: MediaWidth; height: number | null } | null>(null);
  const { width, height, align } = node.attrs as { width: MediaWidth; height?: number | null; align: MediaAlign };
  const spans = spansWidth(node.attrs);
  /** Its width in pixels, when it has one; a share of the column is measured instead. */
  const px = typeof width === "number" ? width : null;
  const src = preview ?? ((node.attrs[source] as string) || "");

  const select = useCallback(() => {
    if (!view) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, getPos())));
    view.focus();
  }, [view, getPos]);
  const setPickerOpen = useCallback(
    (open: boolean) => {
      if (!view || open === (mediaPicker(view.state) === getPos())) return;
      (open ? openMediaPicker(getPos()) : closeMediaPicker())(view.state, view.dispatch);
    },
    [view, getPos],
  );

  /** The size a handle moved by `dx`, `dy` from where it started gives, from the frame's size then. */
  const sizeFor = (
    side: MediaResizeSide,
    rect: { width: number; height: number },
    column: number,
    dx: number,
    dy: number,
  ): { width: MediaWidth; height: number | null } => {
    const startHeight = height ?? null;
    if (side === "bottom") return { width, height: Math.round(Math.max(minHeight, rect.height + dy)) };
    const pace = (align === "center" ? 2 : 1) * (side === "left" ? -1 : 1);
    const w = Math.round(Math.min(column, Math.max(minWidth, rect.width + dx * pace)));
    // As wide as the column, a block that fills it by default needs no width of its own.
    return { width: fill && w >= column ? null : w, height: startHeight };
  };
  /** Store a size a handle gave, when it changed. */
  const commitSize = (side: MediaResizeSide, next: { width: MediaWidth; height: number | null }) => {
    if (!view) return;
    // A width of its own puts a block that reached past the column back in it.
    const attrs: Record<string, unknown> = side === "bottom" ? { height: next.height } : { width: next.width, layout: null };
    const changed = side === "bottom" ? next.height !== (height ?? null) : next.width !== width;
    if (changed) setMediaAttrs(getPos(), attrs)(view.state, view.dispatch);
  };

  const startResize = (side: MediaResizeSide) => (event: ReactPointerEvent<HTMLElement>) => {
    const box = frame.current;
    if (!editable || !view || !box || event.button !== 0) return;
    // Not a click into the text: keep the selection and the focus where they are.
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const rect = box.getBoundingClientRect();
    const column = (box.parentElement as HTMLElement).clientWidth;
    const start = { x: event.clientX, y: event.clientY };
    let next: { width: MediaWidth; height: number | null } = { width, height: height ?? null };
    const move = (e: globalThis.PointerEvent) => {
      next = sizeFor(side, rect, column, e.clientX - start.x, e.clientY - start.y);
      setLive(next);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      setLive(null);
      commitSize(side, next);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  const resizeByKey = (side: MediaResizeSide) => (event: ReactKeyboardEvent<HTMLElement>) => {
    const box = frame.current;
    const keys = side === "bottom" ? { ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1 };
    const direction = keys[event.key as keyof typeof keys];
    if (!editable || !view || !box || !direction) return;
    event.preventDefault();
    const step = (event.shiftKey ? 50 : 10) * direction;
    const column = (box.parentElement as HTMLElement).clientWidth;
    const rect = box.getBoundingClientRect();
    // From its stored size, so keys pressed faster than it draws each count.
    commitSize(side, sizeFor(side, { width: px ?? rect.width, height: height ?? rect.height }, column, step, step));
  };

  return {
    node,
    getPos,
    selected,
    inCaption,
    pickerOpen,
    editable,
    empty: !src,
    preview,
    src,
    align,
    width: live ? live.width : width,
    spans,
    height: live ? live.height : (height ?? null),
    minWidth,
    minHeight,
    resizing: !!live,
    dragging,
    select,
    setPickerOpen,
    startResize,
    resizeByKey,
    frameRef,
  };
}

const Context = createContext<UseMediaBlock | null>(null);

/** The media block a part is in. */
export function useMediaBlockContext(): UseMediaBlock {
  const value = useContext(Context);
  if (!value) throw new Error("MediaBlock parts go inside <MediaBlock.Root>.");
  return value;
}

type RootProps = NodeViewComponentProps &
  Omit<UseMediaBlockOptions, "preview"> & {
    /** A `data-*` attribute that names the type, for styles: `"data-image-block"`. */
    kind: string;
    [PREVIEW_ATTR]?: string;
    "data-placeholder"?: string;
  };

/**
 * A media block's `<figure>`, for a node view: give it the view's props and ref. Unstyled; it has
 * `data-media`, the `kind` attribute, `data-align` (and `data-layout` past the text column), `data-selected`, `data-empty` (no source),
 * `data-caption="hidden"` (no caption and the cursor elsewhere), `data-resizing`,
 * `data-media-uploading` while its file uploads, and `data-fill` for one as wide as the column by
 * default. `--editor-media-width` and `--editor-media-height` hold its size.
 */
export const Root = forwardRef<HTMLElement, RootProps>(function MediaBlockRoot(
  { nodeProps, children, kind, source, fill, minWidth, minHeight, [PREVIEW_ATTR]: preview, "data-placeholder": _placeholder, ...props },
  ref,
) {
  const block = useMediaBlock(nodeProps, { source, fill, minWidth, minHeight, preview: preview ?? null });
  const style: Record<string, string> = {};
  const layout = blockWidthAttrs(block.node.attrs.layout);
  const width = mediaWidthCSS(block.width);
  if (width && !block.node.attrs.layout) style["--editor-media-width"] = width;
  if (block.height) style["--editor-media-height"] = `${block.height}px`;
  return (
    <Context.Provider value={block}>
      <figure
        {...props}
        ref={ref}
        {...{ [kind]: "" }}
        data-media=""
        data-align={block.align}
        {...layout}
        data-fill={fill ? "" : undefined}
        data-selected={block.selected ? "" : undefined}
        data-empty={block.empty ? "" : undefined}
        data-caption={block.node.content.size || block.inCaption ? undefined : "hidden"}
        data-resizing={block.resizing ? "" : undefined}
        aria-busy={block.preview ? true : undefined}
        style={{ ...props.style, ...style } as CSSProperties}
      >
        {children}
      </figure>
    </Context.Provider>
  );
});

/**
 * What the block shows, `[data-slot=media-frame]`: the picture, the player or the page, and the
 * handles. A press on it selects the block whole, as clicking an atom does; from the keyboard, the
 * arrows select it.
 */
export const Frame = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div"> & { selectOnPress?: boolean }>(function MediaBlockFrame(
  { selectOnPress = true, onMouseDown, ...props },
  ref,
) {
  const block = useMediaBlockContext();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press selects the block, as clicking an atom does; from the keyboard the arrows select it.
    <div
      {...props}
      ref={(el) => {
        (block.frameRef as (el: HTMLDivElement | null) => void)(el);
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      data-slot="media-frame"
      contentEditable={false}
      onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
        onMouseDown?.(event);
        if (event.defaultPrevented || !selectOnPress || event.button !== 0) return;
        if ((event.target as Element).closest("button, a, [data-slot=media-resize]")) return;
        event.preventDefault();
        block.select();
      }}
    />
  );
});

/**
 * A handle to resize the block from one side, `[data-slot=media-resize][data-side]`. Not drawn
 * while the block can't be edited, has nothing to show, or spans the column.
 */
export function Resize({ side, ...props }: ComponentPropsWithoutRef<"div"> & { side: MediaResizeSide }) {
  const block = useMediaBlockContext();
  if (!block.editable || block.empty || (side !== "bottom" && block.spans)) return null;
  const vertical = side !== "bottom";
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={vertical ? "Resize width" : "Resize height"}
      aria-valuenow={(vertical ? (typeof block.width === "number" ? block.width : null) : block.height) ?? undefined}
      aria-valuemin={vertical ? block.minWidth : block.minHeight}
      {...props}
      data-slot="media-resize"
      data-side={side}
      onPointerDown={block.startResize(side)}
      onKeyDown={block.resizeByKey(side)}
    />
  );
}

/**
 * Over a player or a page, `[data-slot=media-shield]`: it takes the pointer while the block isn't
 * selected (or something is dragged over it, or it is being resized), so a click selects the block
 * and a drop lands in the editor. Selects on click, not press: once the block is selected the shield
 * is gone, and the release must still land on this page rather than in the frame.
 */
export function Shield(props: ComponentPropsWithoutRef<"div">) {
  const block = useMediaBlockContext();
  if (block.selected && !block.dragging && !block.resizing) return null;
  return <div {...props} data-slot="media-shield" aria-hidden onMouseDown={(e) => e.preventDefault()} onClick={block.select} />;
}

/** The button an empty block shows, `[data-slot=media-placeholder]`, that opens its picker. */
export function Placeholder({ children, ...props }: ComponentPropsWithoutRef<"button">) {
  const block = useMediaBlockContext();
  return (
    <button
      type="button"
      {...props}
      data-slot="media-placeholder"
      aria-haspopup="dialog"
      aria-expanded={block.pickerOpen}
      disabled={!block.editable}
      // Keep the text's focus: the picker takes it.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => block.setPickerOpen(true)}
    >
      {children}
    </button>
  );
}

/**
 * The caption, the node's content: a `figcaption` with `data-placeholder` (`placeholder`, or
 * `MediaLabels`' caption) while the cursor is in an empty one.
 */
export function Caption({ nodeProps, placeholder, children }: { nodeProps: NodeViewComponentProps["nodeProps"]; placeholder?: string; children?: ReactNode }) {
  const block = useMediaBlockContext();
  const labels = useContext(MediaLabels);
  return (
    <figcaption
      ref={nodeProps.contentDOMRef as Ref<HTMLElement>}
      data-placeholder={block.inCaption && !block.node.content.size ? (placeholder ?? labels.caption) : undefined}
    >
      {children}
    </figcaption>
  );
}
