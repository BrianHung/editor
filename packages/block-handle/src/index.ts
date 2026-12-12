import {
  addEffects,
  changedMapping,
  defineCommand,
  defineEffect,
  definePlugin,
  type Effect,
  effectsIn,
  isRemoteTransaction,
  Priority,
  type TransactionUpdate,
  transactionListeners,
  union,
} from "@editor-components/core";
import { type BlockRange, blockRangeAt, blockRangeOf } from "@editor-components/extensions/block-actions";
import { type Command, type EditorState, Plugin, PluginKey, type PluginView, Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** What `blockHandleOf` reads: what the handle is doing, which only intent (a press, a key) changes. */
export interface BlockHandleState {
  /** The block's menu: closed, or opened from the pointer or from the keyboard (`showBlockMenu`). */
  menu: "pointer" | "keyboard" | null;
  /** A block is being dragged from the handle. */
  dragging: boolean;
}

const key = new PluginKey<BlockHandleState>("block-handle");

/** The block handle's state, or null in an editor without `defineBlockHandle`. */
export const blockHandleOf = (state: EditorState): BlockHandleState | null => key.getState(state) ?? null;

const setMenu = defineEffect<BlockHandleState["menu"]>();
const setDragging = defineEffect<boolean>();
/** Hide the handle until the pointer moves over a block again. */
const hide = defineEffect<null>();

function apply(tr: Transaction, value: BlockHandleState): BlockHandleState {
  let { menu, dragging } = value;
  for (const effect of effectsIn(tr)) {
    if (effect.is(setMenu)) menu = effect.value;
    else if (effect.is(setDragging)) dragging = effect.value;
  }
  return menu === value.menu && dragging === value.dragging ? value : { menu, dragging };
}

/** A transaction of the handle's alone, outside the history. */
const handleTr = (state: EditorState, ...effects: Effect<unknown>[]) => addEffects(state.tr, ...effects).setMeta("addToHistory", false);

const openMenu =
  (from: "pointer" | "keyboard"): Command =>
  (state, dispatch) => {
    if (!key.getState(state) || (from === "keyboard" && !blockRangeOf(state))) return false;
    dispatch?.(handleTr(state, setMenu.of(from)));
    return true;
  };

/** Open the block's menu, from its handle. */
export const openBlockMenu: Command = openMenu("pointer");

/**
 * Open the menu of the block with the cursor, from the text, putting focus back in the text after:
 * ⌘/. Move it with `showBlockMenu.bind(keys)`, or take it off with `showBlockMenu.bind([])`.
 */
export const showBlockMenu = defineCommand({ name: "showBlockMenu", keys: ["Mod-/"], priority: Priority.high, fallback: openMenu("keyboard") });

/** Close the block's menu. */
export const closeBlockMenu: Command = (state, dispatch) => {
  if (!key.getState(state)?.menu) return false;
  dispatch?.(handleTr(state, setMenu.of(null)));
  return true;
};

/** Hide the handle until the pointer moves over a block again. */
export const hideBlockHandle: Command = (state, dispatch) => {
  if (!key.getState(state)) return false;
  dispatch?.(handleTr(state, hide.of(null)));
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
  view.dispatch(handleTr(view.state, setDragging.of(true), setMenu.of(null)));
}

/** Where the block under the pointer starts, or null: `get` and `subscribe` are `useSyncExternalStore`'s. */
export interface BlockHover {
  get(): number | null;
  subscribe(listener: () => void): () => void;
}

/** The block under the pointer, written only by the handle's plugin view and its edit listener. */
class Hover implements BlockHover {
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

/** Each view's hovered block, kept for the view's life, whatever reconfigures it, as the view's own input state is. */
const hovers = new WeakMap<EditorView, Hover>();

function hoverOf(view: EditorView): Hover {
  let hover = hovers.get(view);
  if (!hover) hovers.set(view, (hover = new Hover()));
  return hover;
}

/**
 * The block under the pointer in `view`, kept outside the editor state so a pointer crossing blocks
 * makes no transaction. Another peer's edit moves it; typing and `hideBlockHandle` clear it.
 */
export const blockHoverOf = (view: EditorView): BlockHover => hoverOf(view);

// By node type, as `instanceof` can't tell a node of another window (an editor in an iframe).
const isNode = (target: EventTarget | null): target is Node => !!target && "nodeType" in target;
const isHTMLElement = (node: Node | null): node is HTMLElement => node?.nodeType === 1 && "style" in node;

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
function dragImage(view: EditorView, block: BlockRange): HTMLElement | null {
  const first = view.nodeDOM(block.from);
  if (!isHTMLElement(first) || block.endIndex - block.startIndex < 2) return isHTMLElement(first) ? first : null;
  const stack = view.dom.ownerDocument.createElement("div");
  stack.style.cssText = `position:fixed;top:-10000px;left:0;width:${first.offsetWidth}px;pointer-events:none`;
  stack.className = view.dom.className;
  stack.setAttribute("data-slot", view.dom.getAttribute("data-slot") ?? "");
  for (let i = block.startIndex, pos = block.from; i < block.endIndex; i++) {
    const dom = view.nodeDOM(pos);
    if (isHTMLElement(dom)) stack.append(dom.cloneNode(true));
    pos += block.parent.child(i).nodeSize;
  }
  // Inside the editor's parent, so its tokens and styles apply to the copy.
  (view.dom.parentElement ?? view.dom.ownerDocument.body).append(stack);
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
 *
 * Nothing is written while a button is down: an editor state written in the middle of a click or a
 * drag of the text would put the selection back where it was before the press. A press ends at
 * mouseup, or at the first move with no button down (a drag of a block ends without a mouseup).
 */
class HandleView implements PluginView {
  private readonly hover: Hover;
  private frame = 0;
  private pressed = false;
  /** The last pointer was a finger, which hovers nothing. */
  private touch = false;
  private readonly canHover: MediaQueryList | undefined;
  private listening = false;

  constructor(
    private readonly view: EditorView,
    private readonly win: Window & typeof globalThis,
  ) {
    this.hover = hoverOf(view);
    // A finger hovers nothing: the mouse events a tap fires after its pointer events show no handle,
    // as Notion's phone app shows none, and the block's menu is ⌘/ away. Nor does a device whose
    // primary pointer can't hover, whatever pointer the events claim.
    this.canHover = this.win.matchMedia?.("(hover: hover)");
    view.dom.addEventListener("mousemove", this.move);
    this.win.addEventListener("pointerdown", this.pointer, true);
    this.win.addEventListener("pointermove", this.pointer, true);
    this.win.addEventListener("mousedown", this.down, true);
    this.win.addEventListener("mouseup", this.up, true);
  }

  update() {
    this.listenWhileDragging(!!key.getState(this.view.state)?.dragging);
  }

  destroy() {
    this.win.cancelAnimationFrame(this.frame);
    this.hover.set(null);
    this.view.dom.removeEventListener("mousemove", this.move);
    this.win.removeEventListener("pointerdown", this.pointer, true);
    this.win.removeEventListener("pointermove", this.pointer, true);
    this.win.removeEventListener("mousedown", this.down, true);
    this.win.removeEventListener("mouseup", this.up, true);
    this.listenWhileDragging(false);
  }

  private hovers() {
    return !this.touch && (this.canHover?.matches ?? true);
  }

  private follow(x: number, y: number) {
    this.win.cancelAnimationFrame(this.frame);
    this.frame = this.win.requestAnimationFrame(() => {
      const { view } = this;
      if (view.isDestroyed || this.pressed || view.composing || key.getState(view.state)?.dragging !== false) return;
      this.hover.set(blockAtPoint(view, x, y));
    });
  }

  private pointer = (e: PointerEvent) => {
    this.touch = e.pointerType === "touch";
  };

  private down = () => {
    this.pressed = true;
    this.win.cancelAnimationFrame(this.frame);
  };

  private up = (e: MouseEvent) => {
    this.pressed = false;
    if (this.hovers() && isNode(e.target) && this.view.dom.contains(e.target)) this.follow(e.clientX, e.clientY);
  };

  private move = (e: MouseEvent) => {
    if (e.buttons) return this.win.cancelAnimationFrame(this.frame);
    this.pressed = false;
    if (this.hovers()) this.follow(e.clientX, e.clientY);
  };

  // The handle hides while a block is dragged, so the button that started the drag may be gone when
  // it ends, and its dragend with it. End it after the drop has been handled (bubbling, so ProseMirror
  // still sees what was dragged), or at the first mouse move after a drag that dropped nowhere.
  private end = () => {
    const { view } = this;
    view.dragging = null;
    if (view.isDestroyed || !key.getState(view.state)?.dragging) return;
    view.dispatch(handleTr(view.state, setDragging.of(false), hide.of(null)));
  };

  // A drop just above the first block, below the last, or in the gutter beside them lands outside the
  // editor's element, where ProseMirror never sees it. While a block is dragged, such an event is
  // passed on to the editor at the nearest point inside its first or last block, so the drop cursor
  // shows there and the block moves to the start or the end. It listens last (bubbling, on the
  // window) and leaves alone what something nearer took first: a drop beside a block, which the
  // columns plugin takes past a block's edge, would otherwise be pulled inside and land between blocks.
  private forward = (e: Event) => {
    const { view, win } = this;
    if (typeof win.DragEvent === "undefined" || !(e instanceof win.DragEvent) || view.isDestroyed || e.defaultPrevented) return;
    if (isNode(e.target) && view.dom.contains(e.target)) return;
    const point = nearestInside(view.dom, e.clientX, e.clientY);
    if (!point) return;
    e.preventDefault();
    e.stopPropagation();
    view.dom.dispatchEvent(new win.DragEvent(e.type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, dataTransfer: e.dataTransfer }));
  };

  private listenWhileDragging(on: boolean) {
    if (on === this.listening) return;
    this.listening = on;
    const listeners: [string, EventListener][] = [
      ["dragover", this.forward],
      ["drop", this.forward],
      ["drop", this.end],
      ["dragend", this.end],
      ["mousemove", this.end],
    ];
    for (const [type, listener] of listeners) {
      if (on) this.win.addEventListener(type, listener);
      else this.win.removeEventListener(type, listener);
    }
  }
}

/**
 * The hovered block follows the document: mapped through another peer's edit
 * (`isRemoteTransaction`), forgotten when you type, unless a block is being dragged, and hidden by
 * `hideBlockHandle`, each transaction's effects read in order.
 */
function followEdits({ view, transactions, startState, state }: TransactionUpdate) {
  const hover = hovers.get(view);
  const at = hover?.get();
  if (!hover || at == null) return;
  // A gap can't be followed: what changed is unknown.
  let pos: number | null = transactions.length || startState.doc === state.doc ? at : null;
  let dragging = !!key.getState(startState)?.dragging;
  for (const tr of transactions) {
    if (pos !== null && tr.docChanged) {
      if (isRemoteTransaction(tr, state)) {
        const mapped = changedMapping(tr).mapResult(pos, 1);
        pos = mapped.deletedAfter ? null : mapped.pos;
      } else if (!dragging) pos = null;
    }
    for (const effect of effectsIn(tr)) {
      if (effect.is(hide)) pos = null;
      else if (effect.is(setDragging)) dragging = effect.value;
    }
  }
  hover.set(pos);
}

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
      apply,
    },
    // A view in a document with no window has no pointer to follow.
    view: (view) => {
      const win = view.dom.ownerDocument.defaultView;
      return win ? new HandleView(view, win) : {};
    },
  });
  return union(definePlugin(plugin), transactionListeners.of(followEdits), showBlockMenu.keymap);
}
