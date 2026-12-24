import { keydownHandler } from "prosemirror-keymap";
import { markSource } from "./details";
import { type Command, Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

// The platform as prosemirror-keymap and prosemirror-view test for it; neither exports its test.

const nav = typeof navigator !== "undefined" ? navigator : null;

/** Whether `Mod` is ⌘ (prosemirror-keymap's test). */
export const mac = !!nav && /Mac|iP(hone|[oa]d)/.test(nav.platform);

/** Whether this is Safari's engine (prosemirror-view's test). */
export const safari = !!nav && /Apple Computer/.test(nav.vendor);

/*
 * DOM nodes told apart by `nodeType`, as prosemirror-view does: `instanceof Element` is false for an
 * element of another window, such as an editor's in an iframe.
 */

/** @internal Whether `value` is a DOM node, of any window. */
export const isDOMNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "nodeType" in value && typeof value.nodeType === "number";

/** @internal Whether `value` is an element, of any window. */
export const isDOMElement = (value: unknown): value is Element => isDOMNode(value) && value.nodeType === 1;

/** Whether the IME has the key: while composing, and keyCode 229, which browsers send for the keys an IME takes. */
const imeKey = (event: KeyboardEvent) => event.isComposing || event.keyCode === 229;

/** The keys Safari sent first after a composition ended: each commits the composed text. */
const commits = new WeakSet<Event>();
const watched = new WeakSet<Document>();

/**
 * @internal Watch `doc` for the key Safari sends first, within 500ms, after `compositionend`. That key, an
 * Enter more often than not, commits the composed text, so it is the IME's, as prosemirror-view
 * decides for the editor's own text. The mark is made in the capture phase, before any handler
 * asks, so every handler that asks of the same event gets the same answer. A field that takes
 * keys of its own watches as its first key arrives, which is a composition's first key or earlier.
 */
export function watchCompositions(doc: Document): void {
  if (watched.has(doc)) return;
  watched.add(doc);
  let endedAt = Number.NEGATIVE_INFINITY;
  doc.addEventListener("compositionend", (event) => (endedAt = event.timeStamp), true);
  doc.addEventListener(
    "keydown",
    (event) => {
      if (safari && event.timeStamp - endedAt < 500) commits.add(event);
      endedAt = Number.NEGATIVE_INFINITY;
    },
    true,
  );
}

/**
 * @internal Whether a key belongs to an IME composition, from the event alone: what a text field of its own
 * (a link's, an equation's) asks before it acts on Enter. Yes while composing, for keyCode 229, and
 * for Safari's committing key in a document `watchCompositions` watches. The answer depends on the
 * event only, so the app's handler and the part's agree.
 */
export const isComposingKey = (event: KeyboardEvent): boolean => imeKey(event) || commits.has(event);

/**
 * @internal Whether a key in the editor's text belongs to an IME composition: while the view composes, and
 * for the keys the IME has. Enter then is the IME's, never a split, a send or a pick. The key after
 * `compositionend` never reaches a handler: prosemirror-view keeps it.
 */
export const isComposing = (view: EditorView, event: KeyboardEvent): boolean => view.composing || imeKey(event);

/**
 * prosemirror-keymap's plugin, leaving the keys of a composition to the IME. What a key's command
 * dispatches is marked with the key (`markSource`), so its listeners hear `"keyboard"` (`reasonOf`).
 */
export function composingKeymap(bindings: Readonly<Record<string, Command>>): Plugin {
  let pressed: KeyboardEvent | null = null;
  const marked: Record<string, Command> = {};
  for (const [key, command] of Object.entries(bindings))
    marked[key] = (state, dispatch, view) =>
      command(state, dispatch && ((tr) => dispatch(pressed ? markSource(tr, { reason: "keyboard", event: pressed }) : tr)), view);
  const handle = keydownHandler(marked);
  return new Plugin({
    props: {
      handleKeyDown: (view, event) => {
        if (isComposing(view, event)) return false;
        pressed = event;
        try {
          return handle(view, event);
        } finally {
          pressed = null;
        }
      },
    },
  });
}

// The prosemirror-view internals the editor drives, in one place, each checked before it is used: a
// release that changes one makes the feature that needs it step aside rather than throw. A view with
// `readDOMChange` (proposed upstream: docs/upstream/prosemirror-view-read-dom-change.md) is read
// through it instead.

/** A view with the proposed public way to read mutations its own observer didn't see. */
interface PublicReader {
  readDOMChange(mutations: readonly MutationRecord[]): void;
}

/** The view's reader of DOM changes and its record of the DOM selection, as prosemirror-view 1.x keeps them. */
interface DOMReader {
  domObserver: { queue: MutationRecord[]; flush(): void };
  domSel: { sync(force?: boolean): void };
}

const isRecord = (value: unknown): value is Record<string | symbol, unknown> => typeof value === "object" && value !== null;

const hasPublicReader = (view: EditorView): view is EditorView & PublicReader => typeof Reflect.get(view, "readDOMChange") === "function";

function hasDOMReader(view: EditorView): view is EditorView & DOMReader {
  const observer: unknown = Reflect.get(view, "domObserver");
  const selection: unknown = Reflect.get(view, "domSel");
  return (
    isRecord(observer) && Array.isArray(observer.queue) && typeof observer.flush === "function" && isRecord(selection) && typeof selection.sync === "function"
  );
}

/** A view whose observer can read the DOM's selection, as prosemirror-view 1.x has it. */
const hasObserver = (view: EditorView): view is EditorView & { domObserver: { flush(): void } } => {
  const observer: unknown = Reflect.get(view, "domObserver");
  return isRecord(observer) && typeof observer.flush === "function";
};

/**
 * Read the browser's selection into the state now, if it changed since the view last wrote or read
 * it: a click's, a tap's or a double-click's, before the `selectionchange` that would. Call it
 * before dispatching from a DOM event: every transaction draws the state's selection, and without
 * this one it would draw the old one back over the browser's. It is what prosemirror-view's own
 * keydown does first.
 */
export function readDOMSelection(view: EditorView): void {
  if (hasObserver(view) && !view.isDestroyed) view.domObserver.flush();
}

/** Run `read` with `target[key]` replaced by `value`, putting back the own property (or its absence) after. */
function swapped<T extends object, K extends keyof T>(target: T, key: K, value: T[K], read: () => void): void {
  const own = Object.getOwnPropertyDescriptor(target, key);
  target[key] = value;
  try {
    read();
  } finally {
    if (own) Object.defineProperty(target, key, own);
    else Reflect.deleteProperty(target, key);
  }
}

/**
 * The transactions prosemirror-view makes of `mutations`, as its own observer would, held rather
 * than dispatched, and with the DOM and its selection left as they are (the DOM the edit changed
 * may no longer have the state's offsets). Null when this prosemirror-view can be read neither way:
 * the caller makes the edit another way.
 */
export function readMutations(view: EditorView, mutations: readonly MutationRecord[]): Transaction[] | null {
  const held: Transaction[] = [];
  const hold = (tr: Transaction) => void held.push(tr);
  if (hasPublicReader(view)) {
    swapped(view, "dispatch", hold, () => view.readDOMChange(mutations));
    return held;
  }
  if (!hasDOMReader(view)) return null;
  const { domObserver, domSel } = view;
  const flush = () => {
    domObserver.queue.push(...mutations);
    domObserver.flush();
  };
  swapped(view, "dispatch", hold, () => swapped(domSel, "sync", () => {}, flush));
  return held;
}

/**
 * Start the view's count of clicks again (`input.lastClick`), so its next press is a first click.
 * prosemirror-view counts by the browser's `detail` from 1.44.4 and keeps no such record, so this
 * does nothing there; it stays while react-prosemirror pins 1.44.3.
 */
export function restartClickCount(view: EditorView): void {
  const input: unknown = Reflect.get(view, "input");
  const click = isRecord(input) ? input.lastClick : null;
  if (isRecord(click) && typeof click.time === "number") click.time = 0;
}

/** The plugin that makes a press the browser counts as a first click one to prosemirror-view too. */
export const clickCount = new Plugin({
  props: {
    handleDOMEvents: {
      mousedown(view, event) {
        if (event.detail === 1) restartClickCount(view);
        return false;
      },
    },
  },
});

// Text direction, as CodeMirror's: read from the DOM (the `dir` attribute or CSS `direction` on the
// editor or anything around it), never configured, so the page's own direction is the editor's.

/** Which way text runs: left to right, or right to left. */
export type Direction = "ltr" | "rtl";

/** @internal The direction `element` lays out in, as CSS computes it. */
export function directionOf(element: Element): Direction {
  const win = element.ownerDocument.defaultView;
  return win?.getComputedStyle(element).direction === "rtl" ? "rtl" : "ltr";
}

/** The editor's base direction: its element's CSS `direction`. */
export function textDirection(view: EditorView): Direction {
  return directionOf(view.dom);
}

/**
 * The direction of the line at `pos`, `textDirection.at(view, pos)`: a block with a `dir`
 * of its own, in an editor that runs the other way, gives its own.
 */
function textDirectionAt(view: EditorView, pos: number): Direction {
  const { node } = view.domAtPos(pos);
  const element = isDOMElement(node) ? node : node.parentElement;
  return element ? directionOf(element) : textDirection(view);
}

/** @internal An arrow key, by the side it points to. */
export type ArrowDirection = "left" | "right" | "up" | "down";

/**
 * @internal Whether an arrow moves forward in the document at `pos`: down, and right in left-to-right text or
 * left in right-to-left text.
 * Without a view, right is forward.
 */
export function arrowIsForward(view: EditorView | undefined, dir: ArrowDirection, pos: number): boolean {
  if (dir === "up" || dir === "down") return dir === "down";
  return (dir === "right") !== (!!view && textDirectionAt(view, pos) === "rtl");
}

textDirection.at = textDirectionAt;

/** @internal Options for `scrollerOf`. */
export interface ScrollerOptions {
  /** Only an element whose content overflows it, so one that scrolls now. */
  overflowing?: boolean | undefined;
}

/**
 * @internal The nearest element above `el` that scrolls vertically, or null when only the page does. With
 * `overflowing`, only one whose content overflows it.
 */
export function scrollerOf(el: Element, { overflowing = false }: ScrollerOptions = {}): HTMLElement | null {
  const win = el.ownerDocument.defaultView;
  for (let at = el.parentElement; win && at && at !== at.ownerDocument.documentElement; at = at.parentElement) {
    const { overflowY } = win.getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && (!overflowing || at.scrollHeight > at.clientHeight)) return at;
  }
  return null;
}

/**
 * @internal `view.posAtDOM`, or null where it throws: for a node the view draws but hasn't mapped yet
 * (a node view's own DOM, or one being drawn), or no longer draws (between a change and its redraw).
 */
export function posAtDOMOrNull(view: EditorView, node: Node, offset: number): number | null {
  try {
    return view.posAtDOM(node, offset);
  } catch {
    // Its only way to say the node isn't mapped.
    return null;
  }
}

/**
 * @internal `view.coordsAtPos`, or null where it throws: for a position the document no longer has
 * (a range read before a remote edit), or in a view with no layout.
 */
export function coordsAtPosOrNull(view: EditorView, pos: number, side?: number): { left: number; right: number; top: number; bottom: number } | null {
  try {
    return view.coordsAtPos(pos, side);
  } catch {
    // Its only way to say the position isn't drawn.
    return null;
  }
}
