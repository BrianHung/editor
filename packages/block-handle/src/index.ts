import {
  addEffects,
  changedMapping,
  defineCommand,
  defineEffect,
  definePlugin,
  effectOf,
  isRemoteTransaction,
  Priority,
  transactionListeners,
  union,
} from "@editor-components/core";
import { type BlockRange, blockRangeOf, blockRangeAt } from "@editor-components/extensions/block-actions";
import { type Command, type EditorState, Plugin, PluginKey, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** What `blockHandleOf` reads: what the handle is doing, which only intent (a press, a key) changes. */
export interface BlockHandleState {
  /** The block's menu: closed, or opened from the pointer or from the keyboard (`defineBlockHandle`'s `key`). */
  menu: "pointer" | "keyboard" | null;
  /** A block is being dragged from the handle. */
  dragging: boolean;
}

const key = new PluginKey<BlockHandleState>("block-handle");

/** The block handle's state, or null in an editor without `defineBlockHandle`. */
export const blockHandleOf = (state: EditorState): BlockHandleState | null => key.getState(state) ?? null;

/**
 * Where the block under the pointer starts, or null: kept by the handle's plugin view outside the
 * editor state, so a pointer crossing blocks makes no transaction. Another peer's edit moves it;
 * typing clears it. `subscribe` and `get` are `useSyncExternalStore`'s.
 */
export class BlockHover {
  private value: number | null = null;
  private listeners = new Set<() => void>();
  get = (): number | null => this.value;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  set(value: number | null) {
    if (value === this.value) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  }
}

const hoverStores = new WeakMap<EditorView, BlockHover>();

/** The block under the pointer in `view`, one store for the view's life, whatever reconfigures it. */
export function blockHoverOf(view: EditorView): BlockHover {
  let hover = hoverStores.get(view);
  if (!hover) hoverStores.set(view, (hover = new BlockHover()));
  return hover;
}

/** A change to the handle's state: any of its fields. */
const setHandle = defineEffect<Partial<BlockHandleState>>();

const update = (state: EditorState, change: Partial<BlockHandleState>) => addEffects(state.tr, setHandle.of(change)).setMeta("addToHistory", false);

/** Options for `openBlockMenu`. */
export interface OpenBlockMenuOptions {
  /** What opened it: the handle (the default), or a key, which puts focus back in the text after. */
  from?: "pointer" | "keyboard";
}

/** Open the block's menu. From the keyboard it is for the block with the cursor, so it needs one. */
export const openBlockMenu =
  ({ from = "pointer" }: OpenBlockMenuOptions = {}): Command =>
  (state, dispatch) => {
    if (!key.getState(state) || (from === "keyboard" && !blockRangeOf(state))) return false;
    dispatch?.(update(state, { menu: from }));
    return true;
  };

/**
 * Open the menu of the block with the cursor, from the text (`openBlockMenu({ from: "keyboard" })`):
 * ⌘/. Move it with `showBlockMenu.bind(keys)`, or take it off with `showBlockMenu.bind([])`.
 */
export const showBlockMenu = defineCommand({ name: "showBlockMenu", keys: ["Mod-/"], priority: Priority.high, fallback: openBlockMenu({ from: "keyboard" }) });

/** Close the block's menu. */
export const closeBlockMenu: Command = (state, dispatch) => {
  if (!key.getState(state)?.menu) return false;
  dispatch?.(update(state, { menu: null }));
  return true;
};

/** Hide the handle until the pointer moves over a block again. Needs the view, which keeps the hovered block. */
export const hideBlockHandle: Command = (state, dispatch, view) => {
  const hover = view && key.getState(state) ? blockHoverOf(view) : null;
  if (hover?.get() == null) return false;
  if (dispatch) hover.set(null);
  return true;
};

/**
 * Start dragging `block` from the handle: put the selected blocks on `dataTransfer` and in
 * ProseMirror's `view.dragging`, so its drop moves them. Select the blocks first (`selectBlock`).
 */
export function dragBlock(view: EditorView, dataTransfer: DataTransfer, block: BlockRange): void {
  const slice = view.state.selection.content();
  const { dom, text } = view.serializeForClipboard(slice);
  dataTransfer.clearData();
  dataTransfer.setData("text/html", dom.innerHTML);
  dataTransfer.setData("text/plain", text);
  dataTransfer.effectAllowed = "copyMove";
  const image = dragImage(view, block);
  if (image) dataTransfer.setDragImage(image, 0, 0);
  view.dragging = { slice, move: true };
  view.dispatch(update(view.state, { dragging: true, menu: null }));
}

/** The block under the pointer: a list item rather than its paragraph, and one block of several selected. */
function blockAtPoint(view: EditorView, x: number, y: number): number | null {
  const box = view.dom.getBoundingClientRect();
  // The handle sits in the margin, so a point there counts as the line beside it.
  const hit = view.posAtCoords({ left: Math.min(Math.max(x, box.left + 1), box.right - 1), top: y });
  if (!hit) return null;
  const { doc } = view.state;
  const inside = hit.inside >= 0 ? doc.nodeAt(hit.inside) : null;
  // An atom (a divider, an image, an equation) is its own block.
  if (inside?.isBlock && inside.isAtom) return blockRangeAt(view.state, hit.inside)?.from ?? null;
  // A point in a block's padding below its content is at the block's end: the block is the one
  // before it, not the next.
  const atEnd = inside != null && hit.pos === hit.inside + inside.nodeSize - 1;
  const range = blockRangeOf(view.state, Selection.near(doc.resolve(hit.pos), atEnd ? -1 : 1));
  return range ? range.from : null;
}

/**
 * What a drag shows under the pointer: the block, or for several a copy of them all, put in the page
 * for the moment the browser takes its picture.
 */
function dragImage(view: EditorView, block: BlockRange): Element | null {
  const first = view.nodeDOM(block.from);
  if (!(first instanceof HTMLElement) || block.endIndex - block.startIndex < 2) return first instanceof Element ? first : null;
  const stack = document.createElement("div");
  stack.style.cssText = `position:fixed;top:-10000px;left:0;width:${first.offsetWidth}px;pointer-events:none`;
  stack.className = view.dom.className;
  stack.setAttribute("data-slot", view.dom.getAttribute("data-slot") ?? "");
  for (let i = block.startIndex, pos = block.from; i < block.endIndex; i++) {
    const dom = view.nodeDOM(pos);
    if (dom instanceof HTMLElement) stack.append(dom.cloneNode(true));
    pos += block.parent.child(i).nodeSize;
  }
  // Inside the editor's parent, so its tokens and styles apply to the copy.
  (view.dom.parentElement ?? document.body).append(stack);
  setTimeout(() => stack.remove());
  return stack;
}

/** How far outside the editor a drop still counts as near it: beside it (the handle's gutter), above and below. */
const NEAR = { side: 64, above: 120, below: 240 };

/**
 * A point inside `dom`'s first or last block for a point near `dom` but outside it: above the first
 * block, below the last, or beside them. Null when the point is too far away to mean the editor.
 */
function nearestInside(dom: HTMLElement, x: number, y: number): { x: number; y: number } | null {
  const rect = dom.getBoundingClientRect();
  if (x < rect.left - NEAR.side || x > rect.right + NEAR.side || y < rect.top - NEAR.above || y > rect.bottom + NEAR.below) return null;
  const first = dom.firstElementChild?.getBoundingClientRect();
  const last = dom.lastElementChild?.getBoundingClientRect();
  if (!first || !last) return null;
  const inside = Math.min(Math.max(x, rect.left + 8), rect.right - 8);
  if (y <= first.top) return { x: inside, y: first.top + 2 };
  if (y >= last.bottom) return { x: inside, y: last.bottom - 2 };
  return { x: inside, y };
}

/**
 * Follows the pointer to the block under it, and while a block is dragged, ends the drag however it
 * ends and passes drops just outside the editor in to it.
 */
function blockHandleView(view: EditorView) {
  let frame = 0;
  // Nothing is written while a button is down: an editor state written in the middle of a click or
  // a drag of the text would put the selection back where it was before the press. A press ends at
  // mouseup, or at the first move with no button down (a drag of a block ends without a mouseup).
  let pressed = false;
  const hover = blockHoverOf(view);
  const follow = (x: number, y: number) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (view.isDestroyed || pressed || view.composing || key.getState(view.state)?.dragging !== false) return;
      hover.set(blockAtPoint(view, x, y));
    });
  };
  const down = () => {
    pressed = true;
    cancelAnimationFrame(frame);
  };
  // A finger hovers nothing: the mouse events a tap fires after its pointer events show no handle,
  // as Notion's phone app shows none, and the block's menu is ⌘/ away. Nor does a device whose
  // primary pointer can't hover, whatever pointer the events claim.
  let touch = false;
  const canHover = view.dom.ownerDocument.defaultView?.matchMedia?.("(hover: hover)");
  const hovers = () => !touch && (canHover?.matches ?? true);
  const pointer = (e: PointerEvent) => {
    touch = e.pointerType === "touch";
  };
  const up = (e: MouseEvent) => {
    pressed = false;
    if (hovers() && e.target instanceof Node && view.dom.contains(e.target)) follow(e.clientX, e.clientY);
  };
  const move = (e: MouseEvent) => {
    if (e.buttons) return cancelAnimationFrame(frame);
    pressed = false;
    if (hovers()) follow(e.clientX, e.clientY);
  };
  view.dom.addEventListener("mousemove", move);
  window.addEventListener("pointerdown", pointer, true);
  window.addEventListener("pointermove", pointer, true);
  window.addEventListener("mousedown", down, true);
  window.addEventListener("mouseup", up, true);

  // The handle hides while a block is dragged, so the button that started the drag may be gone when
  // it ends, and its dragend with it. End it after the drop has been handled (bubbling, so ProseMirror
  // still sees what was dragged), or at the first mouse move after a drag that dropped nowhere.
  const end = () => {
    view.dragging = null;
    if (view.isDestroyed || !key.getState(view.state)?.dragging) return;
    hover.set(null);
    view.dispatch(update(view.state, { dragging: false }));
  };
  // A drop just above the first block, below the last, or in the gutter beside them lands outside the
  // editor's element, where ProseMirror never sees it. While a block is dragged, such an event is
  // passed on to the editor at the nearest point inside its first or last block, so the drop cursor
  // shows there and the block moves to the start or the end. It listens last (bubbling, on the
  // window) and leaves alone what something nearer took first: a drop beside a block, which the
  // columns plugin takes past a block's edge, would otherwise be pulled inside and land between blocks.
  const forward = (e: Event) => {
    if (typeof DragEvent === "undefined" || !(e instanceof DragEvent) || view.isDestroyed || e.defaultPrevented) return;
    if (e.target instanceof Node && view.dom.contains(e.target)) return;
    const point = nearestInside(view.dom, e.clientX, e.clientY);
    if (!point) return;
    e.preventDefault();
    e.stopPropagation();
    view.dom.dispatchEvent(new DragEvent(e.type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, dataTransfer: e.dataTransfer }));
  };
  const listeners: [string, EventListener][] = [
    ["dragover", forward],
    ["drop", forward],
    ["drop", end],
    ["dragend", end],
    ["mousemove", end],
  ];
  let listening = false;
  const listen = (on: boolean) => {
    if (on === listening) return;
    listening = on;
    for (const [type, listener] of listeners) (on ? window.addEventListener : window.removeEventListener)(type, listener);
  };
  return {
    update: () => listen(!!key.getState(view.state)?.dragging),
    destroy: () => {
      cancelAnimationFrame(frame);
      hover.set(null);
      view.dom.removeEventListener("mousemove", move);
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("pointermove", pointer, true);
      window.removeEventListener("mousedown", down, true);
      window.removeEventListener("mouseup", up, true);
      listen(false);
    },
  };
}

/**
 * The hovered block follows the document: mapped through another peer's edit
 * (`isRemoteTransaction`), and forgotten when you type, unless a block is being dragged.
 */
const followEdits = transactionListeners.of(({ view, transactions, startState, state }) => {
  const hover = hoverStores.get(view);
  const at = hover?.get();
  if (!hover || at == null || startState.doc === state.doc) return;
  // A gap can't be followed: what changed is unknown.
  let pos: number | null = transactions.length ? at : null;
  for (const tr of transactions) {
    if (pos === null || !tr.docChanged) continue;
    if (isRemoteTransaction(tr, state)) {
      const mapped = changedMapping(tr).mapResult(pos, 1);
      pos = mapped.deletedAfter ? null : mapped.pos;
    } else if (!key.getState(startState)?.dragging) pos = null;
  }
  if (pos !== at) hover.set(pos);
});

/**
 * The handle beside the block under the pointer (`blockHoverOf(view)`, outside the state) and its
 * menu and dragging (`blockHandleOf(state)`). The block is mapped through another peer's edit and
 * forgotten when you type. ⌘/ (`showBlockMenu`) opens the menu for the block with the cursor. Needs
 * `defineBlockActions`. `useBlockHandle` in `/react` reads it.
 */
export function defineBlockHandle() {
  const plugin = new Plugin<BlockHandleState>({
    key,
    state: {
      init: () => ({ menu: null, dragging: false }),
      apply(tr, value) {
        const change = effectOf(tr, setHandle);
        return change ? { ...value, ...change } : value;
      },
    },
    view: blockHandleView,
  });
  return union(definePlugin(plugin), followEdits, showBlockMenu.keymap);
}
