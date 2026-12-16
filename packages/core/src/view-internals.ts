import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

// The prosemirror-view internals the editor drives, in one place, each checked before it is used:
// a release that changes one makes the feature that needs it step aside rather than throw. Both are
// reported upstream; until there is a public way, these are the only reads of a view's privates.

const isRecord = (value: unknown): value is Record<string | symbol, unknown> => typeof value === "object" && value !== null;

/** The view's reader of DOM changes and its record of the DOM selection, as prosemirror-view 1.x keeps them. */
interface DOMReader {
  domObserver: { queue: MutationRecord[]; flush(): void };
  domSel: { sync(force?: boolean): void };
}

function hasDOMReader(view: EditorView): view is EditorView & DOMReader {
  const observer: unknown = Reflect.get(view, "domObserver");
  const selection: unknown = Reflect.get(view, "domSel");
  return (
    isRecord(observer) && Array.isArray(observer.queue) && typeof observer.flush === "function" && isRecord(selection) && typeof selection.sync === "function"
  );
}

/**
 * The transactions prosemirror-view's own observer makes of `mutations`, held rather than
 * dispatched, and with the state's selection kept out of the DOM while it reads (the DOM the edit
 * changed may no longer have its offsets). Null when this prosemirror-view keeps its reader
 * otherwise: the caller makes the edit another way.
 */
export function readMutations(view: EditorView, mutations: readonly MutationRecord[]): Transaction[] | null {
  if (!hasDOMReader(view)) return null;
  const held: Transaction[] = [];
  const { domObserver, domSel } = view;
  const own = Object.getOwnPropertyDescriptor(view, "dispatch");
  const sync = Object.getOwnPropertyDescriptor(domSel, "sync");
  view.dispatch = (tr: Transaction) => void held.push(tr);
  domSel.sync = () => {};
  try {
    domObserver.queue.push(...mutations);
    domObserver.flush();
  } finally {
    if (own) Object.defineProperty(view, "dispatch", own);
    else Reflect.deleteProperty(view, "dispatch");
    if (sync) Object.defineProperty(domSel, "sync", sync);
    else Reflect.deleteProperty(domSel, "sync");
  }
  return held;
}

/** Start the view's count of clicks again (`input.lastClick`), so its next press is a first click; nothing where it keeps no such record. */
export function restartClickCount(view: EditorView): void {
  const input: unknown = Reflect.get(view, "input");
  const click = isRecord(input) ? input.lastClick : null;
  if (isRecord(click) && typeof click.time === "number") click.time = 0;
}
