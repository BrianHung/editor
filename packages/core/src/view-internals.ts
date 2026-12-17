import { Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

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
