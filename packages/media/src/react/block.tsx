import {
  closeMediaPicker,
  type MediaAlign,
  mediaAttrsOf,
  mediaPicker,
  mediaUploadAt,
  type MediaWidth,
  mediaWidthCSS,
  openMediaPicker,
  retryMediaUpload,
  setMediaAttrs,
  spansWidth,
} from "@editor-components/media";
import { blockWidthOf } from "@editor-components/core";
import { type NodeViewComponentProps, shallowEqual, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { useStopEvent } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import {
  type ComponentPropsWithoutRef,
  createContext,
  forwardRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useDragging } from "./dragging";
import { MediaLabels } from "./labels";

/** The narrowest a dragged block gets by default, in CSS pixels. */
export const MIN_MEDIA_WIDTH = 64;
/** The shortest a frame with its own height gets, in CSS pixels. */
export const MIN_MEDIA_HEIGHT = 80;

/** A side a block is resized from: its width from `left` or `right`, its height from `bottom`. */
export type MediaResizeSide = "left" | "right" | "bottom";

/**
 * Where a media block is: waiting for a source (`empty`), filling in from a file (`uploading`, here
 * or on another peer), failed to (`failed`, with Retry here), or showing its source (`ready`).
 */
export type MediaStatus = "empty" | "uploading" | "failed" | "ready";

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
  status: MediaStatus;
  /** The file uploading into it here: its object URL, shown meanwhile. */
  preview: string | null;
  /** The share uploaded, 0 to 1, while it uploads here and the upload says; else null. */
  progress: number | null;
  /** What it shows: the file uploading here, else its source; empty when there is neither. */
  src: string;
  align: MediaAlign;
  /** Its width now, live while a handle is dragged: CSS pixels, a share of the column (`"100%"`), or null for its default. */
  width: MediaWidth;
  /** It spans its column (`width: "100%"`) or reaches past it (a `layout`): no width of its own to drag. */
  spans: boolean;
  /** Its height now, live while the bottom handle is dragged; null for its default. */
  height: number | null;
  /** Its width over its height, when it is known. */
  aspectRatio: number | null;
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
  /** Upload the file that failed again. */
  retry: () => void;
  /** Start dragging a handle, from its `pointerdown`. */
  startResize: (side: MediaResizeSide) => (event: ReactPointerEvent<HTMLElement>) => void;
  /** Move a handle a step with the arrow keys (ten pixels, fifty with Shift), from its `keydown`. */
  resizeByKey: (side: MediaResizeSide) => (event: ReactKeyboardEvent<HTMLElement>) => void;
  /** The element the content is drawn in, which handles resize. */
  frameRef: (el: HTMLDivElement | null) => void;
}

type Size = { width: MediaWidth; height: number | null };

/**
 * The behaviour of a media block's node view: whether it is selected, its caption, its picker, its
 * upload, and resizing by its handles (a centered block grows on both sides, so a side follows the
 * pointer at twice the pace). The view leaves events inside its frame to its own elements, except
 * drags and drops, which the editor handles, so a block dropped over a picture lands. `MediaBlock`'s
 * parts are built on it.
 */
export function useMediaBlock(
  { node, getPos }: Pick<NodeViewComponentProps["nodeProps"], "node" | "getPos">,
  { source = "src", fill = false, minWidth = MIN_MEDIA_WIDTH, minHeight = MIN_MEDIA_HEIGHT }: UseMediaBlockOptions = {},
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
  const upload = useEditorState((state) => mediaUploadAt(state, getPos()), shallowEqual);

  const frame = useRef<HTMLDivElement | null>(null);
  const frameRef = useCallback((el: HTMLDivElement | null) => {
    frame.current = el;
  }, []);
  useStopEvent((_view, event) => {
    if (event.type.startsWith("drag") || event.type === "drop") return false;
    return !!frame.current && event.target instanceof globalThis.Node && frame.current.contains(event.target);
  });

  const [live, setLive] = useState<Size | null>(null);
  // A drag still under way when the block goes (a peer deleted it) stops with it.
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);

  const { width, align, aspectRatio } = mediaAttrsOf(node);
  // An embed has a height of its own; other blocks take theirs from their width and shape.
  const height = typeof node.attrs.height === "number" ? node.attrs.height : null;
  const spans = spansWidth(node.attrs);
  /** Its width in pixels, when it has one; a share of the column is measured instead. */
  const px = typeof width === "number" ? width : null;
  const value: unknown = node.attrs[source];
  const own = typeof value === "string" ? value : "";
  const preview = upload?.local ? upload.preview : null;
  const status: MediaStatus = upload?.status === "failed" ? "failed" : upload && (upload.local || !own) ? "uploading" : own ? "ready" : "empty";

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
  const retry = useCallback(() => {
    if (view && !view.isDestroyed) void retryMediaUpload(view, getPos());
  }, [view, getPos]);

  /** The size a handle moved by `dx`, `dy` from where it started gives, from the frame's size then. */
  const sizeFor = (side: MediaResizeSide, rect: { width: number; height: number }, column: number, dx: number, dy: number): Size => {
    if (side === "bottom") return { width, height: Math.round(Math.max(minHeight, rect.height + dy)) };
    const pace = (align === "center" ? 2 : 1) * (side === "left" ? -1 : 1);
    const w = Math.round(Math.min(column, Math.max(minWidth, rect.width + dx * pace)));
    // As wide as the column, a block that fills it by default needs no width of its own.
    return { width: fill && w >= column ? null : w, height };
  };
  /** Store a size a handle gave, when it changed, on the block if it is still there. */
  const commitSize = (side: MediaResizeSide, next: Size) => {
    if (!view || view.isDestroyed || view.state.doc.nodeAt(getPos())?.type !== node.type) return;
    // A width of its own puts a block that reached past the column back in it.
    const attrs: Record<string, unknown> = side === "bottom" ? { height: next.height } : { width: next.width, layout: null };
    const changed = side === "bottom" ? next.height !== height : next.width !== width;
    if (changed) setMediaAttrs(attrs, getPos())(view.state, view.dispatch);
  };

  const startResize = (side: MediaResizeSide) => (event: ReactPointerEvent<HTMLElement>) => {
    const box = frame.current;
    if (!editable || !view || !box || event.button !== 0) return;
    // Not a click into the text: keep the selection and the focus where they are.
    event.preventDefault();
    stopDrag.current?.();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const rect = box.getBoundingClientRect();
    const column = box.parentElement?.clientWidth ?? rect.width;
    const start = { x: event.clientX, y: event.clientY };
    let next: Size = { width, height };
    const move = (e: PointerEvent) => {
      next = sizeFor(side, rect, column, e.clientX - start.x, e.clientY - start.y);
      setLive(next);
    };
    const stop = () => {
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.removeEventListener(type, end);
      handle.removeEventListener("pointermove", move);
      stopDrag.current = null;
    };
    const end = () => {
      stop();
      setLive(null);
      commitSize(side, next);
    };
    handle.addEventListener("pointermove", move);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, end);
    stopDrag.current = stop;
  };

  const resizeByKey = (side: MediaResizeSide) => (event: ReactKeyboardEvent<HTMLElement>) => {
    const box = frame.current;
    const keys: Readonly<Record<string, number>> = side === "bottom" ? { ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1 };
    const direction = keys[event.key];
    if (!editable || !view || !box || !direction) return;
    event.preventDefault();
    const step = (event.shiftKey ? 50 : 10) * direction;
    const rect = box.getBoundingClientRect();
    const column = box.parentElement?.clientWidth ?? rect.width;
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
    status,
    preview,
    progress: upload?.local ? upload.progress : null,
    src: preview ?? own,
    align,
    width: live ? live.width : width,
    spans,
    height: live ? live.height : height,
    aspectRatio: aspectRatio ?? null,
    minWidth,
    minHeight,
    resizing: !!live,
    dragging,
    select,
    setPickerOpen,
    retry,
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
  UseMediaBlockOptions & {
    /** A `data-*` attribute that names the type, for styles: `"data-image"`. */
    kind: string;
    "data-placeholder"?: string;
  };

/**
 * A media block's `<figure>`, for a node view: give it the view's props and ref. Unstyled; it has
 * `data-media`, the `kind` attribute, `data-align` (and `data-layout` past the text column),
 * `data-selected`, `data-status` (`empty`, `uploading`, `failed`, `ready`), `data-empty`,
 * `data-caption="hidden"` (no caption and the cursor elsewhere), `data-resizing`, and `data-fill`
 * for one as wide as the column by default. `--editor-media-width`, `--editor-media-height` and
 * `--editor-media-aspect` hold its size.
 */
export const Root = forwardRef<HTMLElement, RootProps>(function MediaBlockRoot(
  { nodeProps, children, kind, source, fill, minWidth, minHeight, "data-placeholder": _placeholder, ...props },
  ref,
) {
  const block = useMediaBlock(nodeProps, { source, fill, minWidth, minHeight });
  const style: Record<`--editor-media-${string}`, string> = {};
  const layout = blockWidthOf(block.node);
  const width = mediaWidthCSS(block.width);
  if (width && !layout) style["--editor-media-width"] = width;
  if (block.height) style["--editor-media-height"] = `${block.height}px`;
  if (block.aspectRatio) style["--editor-media-aspect"] = String(block.aspectRatio);
  return (
    <Context.Provider value={block}>
      <figure
        {...props}
        ref={ref}
        {...{ [kind]: "" }}
        data-media=""
        data-align={block.align}
        data-layout={layout ?? undefined}
        data-fill={fill ? "" : undefined}
        data-selected={block.selected ? "" : undefined}
        data-status={block.status}
        data-empty={block.status === "empty" ? "" : undefined}
        data-caption={block.node.content.size || block.inCaption ? undefined : "hidden"}
        data-resizing={block.resizing ? "" : undefined}
        aria-busy={block.status === "uploading" ? true : undefined}
        style={{ ...props.style, ...style }}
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
        block.frameRef(el);
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      data-slot="media-frame"
      contentEditable={false}
      onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
        onMouseDown?.(event);
        if (event.defaultPrevented || !selectOnPress || event.button !== 0) return;
        if (event.target instanceof Element && event.target.closest("button, a, [data-slot=media-resize]")) return;
        event.preventDefault();
        block.select();
      }}
    />
  );
});

/**
 * A handle to resize the block from one side, `[data-slot=media-resize][data-side]`. Not drawn
 * while the block can't be edited, isn't showing its source, or spans the column.
 */
export function Resize({ side, ...props }: ComponentPropsWithoutRef<"div"> & { side: MediaResizeSide }) {
  const block = useMediaBlockContext();
  const labels = useContext(MediaLabels);
  if (!block.editable || block.status !== "ready" || (side !== "bottom" && block.spans)) return null;
  const vertical = side !== "bottom";
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={vertical ? labels.resizeWidth : labels.resizeHeight}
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
 * Where the block's upload is, `[data-slot=media-status][data-state]`, drawn only while it uploads
 * or after it failed. Uploading, a status with `MediaLabels`' uploading and, here, a `<progress>`;
 * failed, an alert and a Retry button (`[data-slot=media-retry]`). `children` replace what it says.
 */
export function Status({ children, ...props }: ComponentPropsWithoutRef<"div">) {
  const block = useMediaBlockContext();
  const labels = useContext(MediaLabels);
  if (block.status === "uploading")
    return (
      <div role="status" {...props} data-slot="media-status" data-state="uploading">
        {children ?? (
          <>
            <span>{labels.uploading}</span>
            {block.progress !== null && <progress aria-label={labels.uploading} max={1} value={block.progress} />}
          </>
        )}
      </div>
    );
  if (block.status === "failed")
    return (
      <div {...props} data-slot="media-status" data-state="failed">
        {children ?? (
          <>
            <span role="alert">{labels.failed}</span>
            <button type="button" data-slot="media-retry" disabled={!block.editable} onClick={block.retry}>
              {labels.retry}
            </button>
          </>
        )}
      </div>
    );
  return null;
}

/**
 * The caption, the node's content: a `figcaption` with `data-placeholder` (`placeholder`, or
 * `MediaLabels`' caption) while the cursor is in an empty one.
 */
export function Caption({ nodeProps, placeholder, children }: { nodeProps: NodeViewComponentProps["nodeProps"]; placeholder?: string; children?: ReactNode }) {
  const block = useMediaBlockContext();
  const labels = useContext(MediaLabels);
  return (
    <figcaption ref={nodeProps.contentDOMRef} data-placeholder={block.inCaption && !block.node.content.size ? (placeholder ?? labels.caption) : undefined}>
      {children}
    </figcaption>
  );
}
