import { type MediaAlign, type MediaWidth, mediaBlock } from "@editor-components/media";
import type { BlockFile } from "./use-media";
import { mediaPickerOf, mediaUploadAt, optionalNumberAttr, spansWidth } from "#internal";
import { useEditorState, useEditorView, useNodeView } from "@editor-components/react";
import { shallowEqual } from "@editor-components/react/utils";
import { useNodePos, useStopEvent } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  createContext,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { type ChangeSource, editorError, isDOMNode, markSource, mode } from "@editor-components/core";

/** Whether something (a block, a file) is being dragged over one window's page, shared by every block in it. */
class Dragging {
  dragging = false;
  private listeners = new Set<() => void>();

  constructor(private readonly win: Window) {}

  private set = (value: boolean) => {
    if (value === this.dragging) return;
    this.dragging = value;
    for (const listener of this.listeners) listener();
  };
  private start = () => this.set(true);
  private end = () => this.set(false);

  subscribe = (listener: () => void) => {
    const { win } = this;
    if (!this.listeners.size) {
      // A drag from the page starts with `dragstart`; a file from the desktop comes in with `dragenter`.
      win.addEventListener("dragstart", this.start);
      win.addEventListener("dragenter", this.start);
      win.addEventListener("dragend", this.end);
      win.addEventListener("drop", this.end);
      // A drag that ends outside the window, or a file's from the desktop, sends no dragend here: the
      // next pointer move ends it.
      win.addEventListener("pointermove", this.end);
    }
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size) return;
      win.removeEventListener("dragstart", this.start);
      win.removeEventListener("dragenter", this.start);
      win.removeEventListener("dragend", this.end);
      win.removeEventListener("drop", this.end);
      win.removeEventListener("pointermove", this.end);
    };
  };
}

/** Each window's store, made by the first block in it to subscribe. */
const byWindow = new WeakMap<Window, Dragging>();

function subscribe(win: Window, listener: () => void) {
  let store = byWindow.get(win);
  if (!store) byWindow.set(win, (store = new Dragging(win)));
  return store.subscribe(listener);
}

/** Whether something is being dragged over the editor's page: frames give up the pointer meanwhile, so a block can be dropped over one. */
export function useDragging(): boolean {
  const win = useEditorView()?.dom.ownerDocument.defaultView ?? null;
  return useSyncExternalStore(
    useCallback((listener: () => void) => (win ? subscribe(win, listener) : () => {}), [win]),
    () => (win && byWindow.get(win)?.dragging) ?? false,
    () => false,
  );
}

/** The narrowest a dragged block gets by default, in CSS pixels. */
export const MIN_MEDIA_WIDTH = 64;
/** The shortest a frame with its own height gets, in CSS pixels. */
export const MIN_MEDIA_HEIGHT = 80;

/** A side a block is resized from: its width from `left` or `right`, its height from `bottom`. */
export type MediaResizeSide = "left" | "right" | "bottom";

/**
 * Where a media block is: waiting for a source (`empty`), filling in from a file (`uploading`, here
 * or on another peer), failed to (`failed`, with Retry here), left unfinished by a peer that went
 * away mid-upload (`stale`), or showing its source (`ready`).
 */
export type MediaStatus = "empty" | "uploading" | "failed" | "stale" | "ready";

/** Options for `MediaBlock.Root`: what the block draws from, and how small it resizes. */
export interface MediaBlockOptions {
  /** The attribute that holds the block's source. Default `"src"`. */
  source?: string | undefined;
  /**
   * Without a width, the block is as wide as the column (a player, a page), rather than as wide as
   * its content (an image). Dragging it to the column's width then stores no width.
   */
  fill?: boolean | undefined;
  /** The narrowest a drag makes it. Default `MIN_MEDIA_WIDTH`. */
  minWidth?: number | undefined;
  /** The shortest a drag from the bottom makes it. Default `MIN_MEDIA_HEIGHT`. */
  minHeight?: number | undefined;
}

/** A media block's node view: its state, and the props for each of its parts. */
export interface UseMediaBlock {
  /** The block's node. */
  node: Node;
  /** Where the block is in the document now. */
  getPos: () => number;
  /** Selected whole. */
  selected: boolean;
  /**
   * Props for an element the block draws, by its `data-slot`: the slot, the style it needs to work,
   * what `nodeAttributes` gives that name, and the block's state (`data-selected`, `data-status`),
   * so a part styles itself by it: `"media-frame": "data-selected:ring-2"`.
   */
  part: (slot: string, style?: CSSProperties) => Record<string, unknown>;
  /** The cursor is in its caption. */
  inCaption: boolean;
  /** Its picker is open. */
  pickerOpen: boolean;
  /** Whether the editor's mode can change it. */
  editable: boolean;
  /** `empty`, `uploading`, `failed`, `stale` (its upload went away) or `ready`. */
  status: MediaStatus;
  /** The name of the file uploading into it, here or on another peer, as the document keeps it. */
  uploadName: string | null;
  /** The block's upload, running or failed, is this peer's, so Retry has its file. */
  canRetry: boolean;
  /** The file uploading into it here: its object URL, shown meanwhile. */
  preview: string | null;
  /** The share uploaded, 0 to 1, while it uploads here and the upload says; else null. */
  progress: number | null;
  /** What it shows: the file uploading here, else its source; empty when there is neither. */
  src: string;
  /** Where it sits in its column: `start`, `center` or `end`. */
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
  /** The least height the bottom handle gives, in CSS pixels. */
  minHeight: number;
  /** A handle is being dragged. */
  resizing: boolean;
  /** Something (a block, a file) is being dragged over the page. */
  dragging: boolean;
  /** Select the block whole. */
  select: () => void;
  /** Open or close its picker. */
  setPickerOpen: (open: boolean, source?: ChangeSource) => void;
  /** Upload the file that failed again. */
  retry: () => void;
  /** Delete the block: a failed or unfinished upload's way out. */
  remove: () => void;
  /** Start dragging a handle, from its `pointerdown`. */
  startResize: (side: MediaResizeSide) => (event: ReactPointerEvent<HTMLElement>) => void;
  /** Move a handle a step with the arrow keys (ten pixels, fifty with Shift), from its `keydown`. */
  resizeByKey: (side: MediaResizeSide) => (event: ReactKeyboardEvent<HTMLElement>) => void;
  /** The element the content is drawn in, which handles resize. */
  frameRef: (el: HTMLDivElement | null) => void;
  /** In a file block, its file: its name, size and address, `download` and `rename`; null in other blocks. */
  file: BlockFile | null;
}

type Size = { width: MediaWidth; height: number | null };

/**
 * @internal The behaviour of a media block's node view: whether it is selected, its caption, its picker, its
 * upload, and resizing by its handles (a centered block grows on both sides, so a side follows the
 * pointer at twice the pace). The view leaves events inside its frame to its own elements, except
 * drags and drops, which the editor handles, so a block dropped over a picture lands. `MediaBlock.Root`
 * puts it in context, for its parts and `useMediaBlock`.
 */
export function useMediaBlockState({
  source = "src",
  fill = false,
  minWidth = MIN_MEDIA_WIDTH,
  minHeight = MIN_MEDIA_HEIGHT,
}: MediaBlockOptions = {}): Omit<UseMediaBlock, "file"> {
  const { node, getPos, part: named } = useNodeView();
  const view = useEditorView();
  const editable = useEditorState(mode.isEditable);
  const dragging = useDragging();
  // `getPos` is for effects and handlers; what renders reads the position as a value.
  const pos = useNodePos();
  const selected = useEditorState((state) => state.selection instanceof NodeSelection && state.selection.from === pos);
  const inCaption = useEditorState((state) => {
    const { $from } = state.selection;
    return $from.depth > 0 && $from.parent.type === node.type && $from.before() === pos;
  });
  const pickerOpen = useEditorState((state) => mediaPickerOf(state) === pos);
  const upload = useEditorState((state) => mediaUploadAt(state, pos), shallowEqual);

  const frame = useRef<HTMLDivElement | null>(null);
  const frameRef = useCallback((el: HTMLDivElement | null) => {
    frame.current = el;
  }, []);
  useStopEvent((_view, event) => {
    if (event.type.startsWith("drag") || event.type === "drop") return false;
    return !!frame.current && isDOMNode(event.target) && frame.current.contains(event.target);
  });

  const { width, align, aspectRatio } = mediaBlock.attrsOf(node);
  // An embed has a height of its own; other blocks take theirs from their width and shape.
  const height = optionalNumberAttr(node, "height");
  const spans = spansWidth(node.attrs);
  const value: unknown = node.attrs[source];
  const own = typeof value === "string" ? value : "";
  const preview = upload?.local ? upload.preview : null;
  const { select, setPickerOpen, retry, remove } = useMediaActions(view, getPos);
  const { live, startResize, resizeByKey } = useMediaResize({ view, editable, frame, node, getPos, width, height, align, fill, minWidth, minHeight });
  const status: MediaStatus =
    upload?.status === "failed" || upload?.status === "stale" ? upload.status : upload && (upload.local || !own) ? "uploading" : own ? "ready" : "empty";

  const part = useCallback(
    (slot: string, style?: CSSProperties) => ({ ...named(slot, style), "data-selected": selected ? "" : undefined, "data-status": status }),
    [named, selected, status],
  );

  return {
    node,
    getPos,
    selected,
    part,
    inCaption,
    pickerOpen,
    editable,
    status,
    uploadName: upload?.name ?? null,
    canRetry: !!upload?.local,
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
    remove,
    startResize,
    resizeByKey,
    frameRef,
  };
}

/** Selecting the block, opening its picker, and retrying or removing its upload. */
function useMediaActions(view: EditorView | null, getPos: () => number) {
  const select = useCallback(() => {
    if (!view) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, getPos())));
    view.focus();
  }, [view, getPos]);
  const setPickerOpen = useCallback(
    (open: boolean, source?: ChangeSource) => {
      if (!view || open === (mediaPickerOf(view.state) === getPos())) return;
      (open ? mediaBlock.openPickerAt(getPos()) : mediaBlock.closePicker)(view.state, source ? (tr) => view.dispatch(markSource(tr, source)) : view.dispatch);
    },
    [view, getPos],
  );
  const retry = useCallback(() => {
    if (view && !view.isDestroyed) void mediaBlock.retryUpload(view, getPos());
  }, [view, getPos]);
  const remove = useCallback(() => {
    if (view && !view.isDestroyed) mediaBlock.removeAt(getPos())(view.state, view.dispatch);
  }, [view, getPos]);

  return { select, setPickerOpen, retry, remove };
}

interface ResizeOptions extends Required<{ [K in "fill" | "minWidth" | "minHeight"]: Exclude<MediaBlockOptions[K], undefined> }> {
  view: EditorView | null;
  editable: boolean;
  /** The element the content is drawn in, measured as a drag starts. */
  frame: RefObject<HTMLDivElement | null>;
  node: Node;
  getPos: () => number;
  width: MediaWidth;
  height: number | null;
  align: MediaAlign;
}

/**
 * Resizing by the block's handles: the size drawn while a handle is dragged (`live`), stored on the
 * block on release; and by the arrow keys, stored at once.
 */
function useMediaResize({ view, editable, frame, node, getPos, width, height, align, fill, minWidth, minHeight }: ResizeOptions) {
  const [live, setLive] = useState<Size | null>(null);
  // A drag still under way when the block goes (a peer deleted it) stops with it.
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);

  /** Its width in pixels, when it has one; a share of the column is measured instead. */
  const px = typeof width === "number" ? width : null;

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
    if (changed) mediaBlock.setAttrs(attrs, { pos: getPos() })(view.state, view.dispatch);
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
    // Released, it stores the size; cancelled, or the capture lost, it draws the old one again.
    const end = (e: Event) => {
      stop();
      setLive(null);
      if (e.type === "pointerup") commitSize(side, next);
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

  return { live, startResize, resizeByKey };
}

/** @internal The block `MediaBlock.Root` draws, for its parts. */
export const MediaBlockContext = createContext<UseMediaBlock | null>(null);

/** The media block a part is in (inside `MediaBlock.Root`), for a part or a view of your own. */
export function useMediaBlock(): UseMediaBlock {
  const value = useContext(MediaBlockContext);
  if (!value) throw editorError("media/outside-root", "MediaBlock parts go inside <MediaBlock.Root>.");
  return value;
}
