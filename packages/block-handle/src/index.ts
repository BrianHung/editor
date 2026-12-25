import {
  Command,
  StateEffect,
  plugin,
  Prec,
  requestMeasure,
  transactionListener,
  type TransactionUpdate,
  ViewPlugin,
  changedMapping,
  effectsIn,
  isDOMElement,
  isDOMNode,
  mapPos,
  mode,
  skipHistory,
  type Extension,
} from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";

import { type BlockRange, blockActions } from "@editor-components/extensions/block-actions";
import { type EditorState, Plugin, PluginKey, type PluginView, Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** What `blockHandleOf` reads: what the handle is doing, which only intent (a press, a key) changes. */
export interface BlockHandleState {
  /** The block's menu: closed, or opened from the pointer or from the keyboard (`blockHandle.openMenu`). */
  menu: "pointer" | "keyboard" | null;
  /** A block is being dragged from the handle. */
  dragging: boolean;
}

const key = new PluginKey<BlockHandleState>("block-handle");

/** The block handle's state, or null in an editor without `blockHandle`. */
export const blockHandleOf = (state: EditorState): BlockHandleState | null => key.getState(state) ?? null;

const setMenu = StateEffect.define<BlockHandleState["menu"]>({ name: "setMenu" });
const setDragging = StateEffect.define<boolean>({ name: "setDragging" });

function apply(tr: Transaction, value: BlockHandleState): BlockHandleState {
  let { menu, dragging } = value;
  for (const effect of effectsIn(tr)) {
    if (effect.is(setMenu)) menu = effect.value;
    else if (effect.is(setDragging)) dragging = effect.value;
  }
  return menu === value.menu && dragging === value.dragging ? value : { menu, dragging };
}

/** A transaction of the handle's alone, outside the history. */
const handleTr = (state: EditorState, ...effects: StateEffect<unknown>[]) => skipHistory(StateEffect.add(state.tr, ...effects));

const openMenu =
  (from: "pointer" | "keyboard"): Command =>
  (state, dispatch) => {
    // The menu's actions edit the blocks: no menu in a mode that can't.
    if (!key.getState(state) || !mode.isEditable(state) || (from === "keyboard" && !blockActions.rangeOf(state))) return false;
    dispatch?.(handleTr(state, setMenu.of(from)));
    return true;
  };

const openBlockMenuAtPointer: Command = openMenu("pointer");

const openBlockMenu = Command.define({ name: "openBlockMenu", keys: ["Mod-/"], prec: Prec.high, fallback: openMenu("keyboard") });

const closeBlockMenu: Command = (state, dispatch) => {
  if (!key.getState(state)?.menu) return false;
  dispatch?.(handleTr(state, setMenu.of(null)));
  return true;
};

function hideBlockHandle(view: EditorView): void {
  handles.get(view)?.hover.set(null);
}

function dragBlock(view: EditorView, dataTransfer: DataTransfer, block: BlockRange): void {
  // Open through the blocks' parents, as `Selection.content` is for all but a node selection, so a
  // drop where only the list an item came from fits keeps that list.
  const { from, to } = view.state.selection;
  const slice = view.state.doc.slice(from, to, true);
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

/** The block under the pointer, written only by the handle's plugin view. */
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

const blockHoverOf = (view: EditorView): BlockHover | null => handles.get(view)?.hover ?? null;

/** Whether an event is a drag's, from any window. */
const isDragEvent = (event: Event): event is DragEvent => "dataTransfer" in event;

/** The block under the pointer: a list item rather than its paragraph, and one block of several selected. */
function blockAtPoint(view: EditorView, x: number, y: number): number | null {
  const box = view.dom.getBoundingClientRect();
  // The handle sits in the margin, so a point there counts as the line beside it.
  const hit = view.posAtCoords({ left: Math.min(Math.max(x, box.left + 1), box.right - 1), top: y });
  if (!hit) return null;
  const { doc } = view.state;
  const inside = hit.inside >= 0 ? doc.nodeAt(hit.inside) : null;
  // An atom (a divider, an image, an equation) is its own block.
  if (inside?.isBlock && inside.isAtom) return blockActions.rangeAt(view.state, hit.inside)?.from ?? null;
  // A point in a block's padding below its content is at the block's end: the block is the one
  // before it, not the next.
  const atEnd = inside != null && hit.pos === hit.inside + inside.nodeSize - 1;
  const range = blockActions.rangeOf(view.state, Selection.near(doc.resolve(hit.pos), atEnd ? -1 : 1));
  return range ? range.from : null;
}

/**
 * What a drag shows under the pointer: the block, or for several a copy of them all, put in the page
 * for the moment the browser takes its picture.
 */
function dragImage(view: EditorView, block: BlockRange): Element | null {
  const first = view.nodeDOM(block.from);
  if (!isDOMElement(first) || block.endIndex - block.startIndex < 2) return isDOMElement(first) ? first : null;
  const stack = view.dom.ownerDocument.createElement("div");
  stack.style.cssText = `position:fixed;top:-10000px;left:0;width:${first.getBoundingClientRect().width}px;pointer-events:none`;
  stack.className = view.dom.className;
  stack.setAttribute("data-slot", view.dom.getAttribute("data-slot") ?? "");
  for (let i = block.startIndex, pos = block.from; i < block.endIndex; i++) {
    const dom = view.nodeDOM(pos);
    if (isDOMElement(dom)) stack.append(dom.cloneNode(true));
    pos += block.parent.child(i).nodeSize;
  }
  // Inside the editor's parent, so its tokens and styles apply to the copy.
  (view.dom.parentElement ?? view.dom.ownerDocument.body).append(stack);
  handles.get(view)?.removeLater(stack);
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

/** The plugin view that follows the pointer to the block under it and ends a block's drag however it ends. */
class HandleView implements PluginView {
  readonly hover = new Hover();
  /** Where the pointer is, for the next measure to find the block under; null when nothing should follow it. */
  private point: { x: number; y: number } | null = null;
  /** A drag's picture, put in the page for the browser to take, and the timer that takes it away. */
  private image: { element: Element; timer: number } | null = null;
  private pressed = false;
  /** The last pointer was a finger, which hovers nothing. */
  private touch = false;
  private readonly canHover: MediaQueryList | undefined;
  private listening = false;

  constructor(
    private readonly view: EditorView,
    private readonly win: Window & typeof globalThis,
  ) {
    // A finger hovers nothing, nor does a device whose primary pointer can't hover, whatever pointer
    // the events claim. A tap shows the tapped block's handle instead, from the mouse events it fires
    // once it ends, so the block's menu is a tap away on a phone too.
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
    this.point = null;
    this.dropImage();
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

  /** Remove a drag's picture once the browser has taken it: in the next task of the editor's window. */
  removeLater(element: Element) {
    this.dropImage();
    this.image = { element, timer: this.win.setTimeout(() => this.dropImage()) };
  }

  private dropImage() {
    if (!this.image) return;
    this.win.clearTimeout(this.image.timer);
    this.image.element.remove();
    this.image = null;
  }

  /** In the view's next measure, find the block under the pointer at (`x`, `y`) and hover it. */
  private follow(x: number, y: number) {
    this.point = { x, y };
    requestMeasure(this.view, {
      key: this,
      read: (view) => {
        const { point } = this;
        if (!point || this.pressed || view.composing || key.getState(view.state)?.dragging !== false) return undefined;
        return blockAtPoint(view, point.x, point.y);
      },
      write: (block) => {
        if (block !== undefined) this.hover.set(block);
      },
    });
  }

  private pointer = (e: PointerEvent) => {
    this.touch = e.pointerType === "touch";
  };

  private down = () => {
    this.pressed = true;
    this.point = null;
  };

  private up = (e: MouseEvent) => {
    this.pressed = false;
    if ((this.touch || this.hovers()) && isDOMNode(e.target) && this.view.dom.contains(e.target)) this.follow(e.clientX, e.clientY);
  };

  private move = (e: MouseEvent) => {
    if (e.buttons) {
      this.point = null;
      return;
    }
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
    view.dispatch(handleTr(view.state, setDragging.of(false)));
    this.hover.set(null);
  };

  // A drop just above the first block, below the last, or in the gutter beside them lands outside the
  // editor's element, where ProseMirror never sees it. While a block is dragged, such an event is
  // passed on to the editor at the nearest point inside its first or last block, so the drop cursor
  // shows there and the block moves to the start or the end. It listens last (bubbling, on the
  // window) and leaves alone what something nearer took first: a drop beside a block, which the
  // columns plugin takes past a block's edge, would otherwise be pulled inside and land between blocks.
  private forward = (e: Event) => {
    const { view, win } = this;
    if (typeof win.DragEvent === "undefined" || !isDragEvent(e) || view.isDestroyed || e.defaultPrevented) return;
    if (isDOMNode(e.target) && view.dom.contains(e.target)) return;
    const point = nearestInside(view.dom, e.clientX, e.clientY);
    if (!point) return;
    e.preventDefault();
    e.stopPropagation();
    view.dom.dispatchEvent(new win.DragEvent(e.type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, dataTransfer: e.dataTransfer }));
  };

  /**
   * The hovered block follows the document: mapped through another peer's edit
   * (`isRemoteTransaction`), and forgotten when you type, unless a block is being dragged.
   */
  followEdits({ transactions, startState, state }: TransactionUpdate) {
    const at = this.hover.get();
    if (at === null) return;
    // A gap can't be followed: what changed is unknown.
    let pos: number | null = transactions.length || startState.doc === state.doc ? at : null;
    let dragging = !!key.getState(startState)?.dragging;
    for (const tr of transactions) {
      if (pos !== null && tr.docChanged) {
        if (isRemoteTransaction(tr, state)) {
          pos = mapPos(pos, changedMapping(tr)) ?? null;
        } else if (!dragging) pos = null;
      }
      for (const effect of effectsIn(tr)) if (effect.is(setDragging)) dragging = effect.value;
    }
    this.hover.set(pos);
  }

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

// The view's window, or the page's for a document with none, as CodeMirror's `view.win`.
const handles = ViewPlugin.define((view) => new HandleView(view, view.dom.ownerDocument.defaultView ?? globalThis.window), { name: "blockHandles" });

const handlePlugin = new Plugin<BlockHandleState>({
  key,
  state: {
    init: () => ({ menu: null, dragging: false }),
    apply,
  },
  view: handles.view,
});

const followEdits = (update: TransactionUpdate) => handles.get(update.view)?.followEdits(update);

/**
 * The handle beside the block under the pointer (`blockHandle.hoverOf(view)`, outside the state) and its
 * menu and dragging (`blockHandleOf(state)`). The block is mapped through another peer's edit and
 * forgotten when you type. ⌘/ (`blockHandle.openMenu`) opens the menu for the block with the cursor. Needs
 * `blockActions`. `useBlockHandle` in `/react` reads it.
 */
export function blockHandle(): Extension {
  return [plugin.of(handlePlugin), transactionListener.of(followEdits), openBlockMenu.keyBinding];
}

/** Close the block's menu. */
blockHandle.closeMenu = closeBlockMenu;

/**
 * Start dragging `block` from the handle: put the selected blocks on `dataTransfer` and in
 * ProseMirror's `view.dragging`, so its drop moves them. Select the blocks first (`selectBlockAt`).
 */
blockHandle.drag = dragBlock;

/** Hide the handle until the pointer moves over a block again. */
blockHandle.hide = hideBlockHandle;

/**
 * Open the menu of the block with the cursor, from the text, putting focus back in the text after:
 * ⌘/. Move it with `blockHandle.openMenu.keys(keys)`, or take it off with `blockHandle.openMenu.keys([])`.
 */
blockHandle.openMenu = openBlockMenu;

/** Open the block's menu, from its handle. */
blockHandle.openMenuAtPointer = openBlockMenuAtPointer;

/**
 * The block under the pointer in `view`, kept outside the editor state so a pointer crossing blocks
 * makes no transaction. Another peer's edit moves it; typing and `blockHandle.hide` clear it. Null
 * in an editor without `blockHandle`.
 */
blockHandle.hoverOf = blockHoverOf;
