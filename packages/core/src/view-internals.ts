import type { Selection, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

// Every reach into prosemirror-view's private parts, in one module that nothing exports in public
// (`npm run lint` fails one that does), each checked before it is used: a release that changes one
// makes the feature that needs it step aside rather than throw. test/view-internals.test.ts holds
// them to the prosemirror-view version installed. A view with `readDOMChange` (proposed upstream:
// docs/upstream/prosemirror-view-read-dom-change.md) is read through it instead.

/** A view with the proposed public way to read mutations its own observer didn't see. */
interface PublicReader {
  readDOMChange(mutations: readonly MutationRecord[]): void;
}

/** The view's observer of its DOM, as prosemirror-view 1.x keeps it. */
interface Observer {
  queue: MutationRecord[];
  forceFlush(always?: boolean): void;
}

const isRecord = (value: unknown): value is Record<string | symbol, unknown> => typeof value === "object" && value !== null;

const hasPublicReader = (view: EditorView): view is EditorView & PublicReader => typeof Reflect.get(view, "readDOMChange") === "function";

/** The view's reader of the DOM selection, as prosemirror-view 1.x keeps it. */
interface SelectionReader {
  sync(force?: boolean): void;
}

const isObserver = (value: unknown): value is Observer => isRecord(value) && Array.isArray(value.queue) && typeof value.forceFlush === "function";

const isSelectionReader = (value: unknown): value is SelectionReader => isRecord(value) && typeof value.sync === "function";

function observerOf(view: EditorView): Observer | null {
  const observer: unknown = Reflect.get(view, "domObserver");
  return isObserver(observer) ? observer : null;
}

function selectionSyncOf(view: EditorView): SelectionReader | null {
  const selection: unknown = Reflect.get(view, "domSel");
  return isSelectionReader(selection) ? selection : null;
}

/**
 * @internal Read what the browser did to the DOM and its selection into the state now, as prosemirror-view's
 * keydown does first (`forceFlush(true)`): a click's, a tap's or a double-click's selection before
 * the `selectionchange` that would read it, and the typing it hasn't read yet, which it dispatches
 * as it would have. Call it before dispatching from a DOM event, which draws the state's selection
 * over the browser's.
 */
export function flushDOM(view: EditorView): void {
  if (!view.isDestroyed) observerOf(view)?.forceFlush(true);
}

/** The state's selection as each view's press began, while the pointer is down. */
const pressedAt = new WeakMap<EditorView, Selection>();
const holding = new WeakSet<SelectionReader>();

/**
 * @internal Leave the DOM's selection to the browser while a pointer is down in `view`: until
 * `releaseDOMSelection`, an update that keeps the state's selection doesn't draw it over the
 * gesture's, as prosemirror-view does after any redraw (a decoration that goes as focus comes).
 * Chromium drops a gesture's selection that script draws over, even with the same one. A selection
 * the state changes to (a triple-click's) is drawn, and the view reads the gesture's as it changes.
 */
export function holdDOMSelection(view: EditorView): void {
  const reader = view.isDestroyed ? null : selectionSyncOf(view);
  if (!reader) return;
  pressedAt.set(view, view.state.selection);
  if (holding.has(reader)) return;
  holding.add(reader);
  const sync = reader.sync.bind(reader);
  reader.sync = (force) => {
    const at = pressedAt.get(view);
    if (!force && at && view.state.selection.eq(at)) return;
    sync(force);
  };
}

/** @internal The pointer `holdDOMSelection` held for is up. */
export function releaseDOMSelection(view: EditorView): void {
  pressedAt.delete(view);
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
 * @internal The transactions prosemirror-view makes of `mutations`, as its own observer would, held rather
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
  const observer = observerOf(view);
  const selection = selectionSyncOf(view);
  if (!observer || !selection) return null;
  const flush = () => {
    observer.queue.push(...mutations);
    observer.forceFlush(true);
  };
  swapped(view, "dispatch", hold, () => swapped(selection, "sync", () => {}, flush));
  return held;
}

/**
 * @internal Start the view's count of clicks again (`input.lastClick`), so its next press is a first click.
 * prosemirror-view counts by the browser's `detail` from 1.44.4 and keeps no such record, so this
 * does nothing there; it stays while react-prosemirror pins 1.44.3.
 */
export function restartClickCount(view: EditorView): void {
  const input: unknown = Reflect.get(view, "input");
  const click = isRecord(input) ? input.lastClick : null;
  if (isRecord(click) && typeof click.time === "number") click.time = 0;
}

/**
 * @internal Describe the view's element by its document's description again, which prosemirror-view finds a
 * position by (`posAtCoords`, a click's start), where something took it off: react-prosemirror
 * makes a view on an element whose document is drawn by making ProseMirror's own description and
 * then destroying it, which takes the element's with it while the React one goes on drawing.
 */
export function redescribeDoc(view: EditorView): void {
  const described: unknown = Reflect.get(view, "docView");
  if (described && Reflect.get(view.dom, "pmViewDesc") !== described) Reflect.set(view.dom, "pmViewDesc", described);
}
