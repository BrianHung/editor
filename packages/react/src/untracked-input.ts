import { Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * Edits the browser makes to the text itself, with no `beforeinput` to take them from:
 * `document.execCommand`, as autofill, some input methods and extensions type. react-prosemirror
 * takes every edit from `beforeinput` and lets React draw it, so its view watches no mutations. An
 * edit like this would miss the state, and leave the DOM no longer the one React drew: the next
 * change React makes to that block throws (`removeChild` of the `<br>` the browser took out of an
 * empty paragraph). This reads the edit as ProseMirror's own observer would, input rules and all,
 * puts back the DOM React drew, then applies the edit, which React draws.
 */
export function untrackedInput(): Plugin {
  return new Plugin({
    view(view) {
      // The mutations of this task only: the browser's edit comes in the same task as its `input`. A
      // later task drops them, as it would React's own, drawn in a task before.
      const win = view.dom.ownerDocument.defaultView ?? globalThis.window;
      let records: MutationRecord[] = [];
      let dropping = 0;
      const observer = new win.MutationObserver((taken) => {
        records.push(...taken);
        dropping ||= win.setTimeout(() => {
          records = [];
          dropping = 0;
        });
      });
      observer.observe(view.dom, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
      const take = () => {
        const all = [...records, ...observer.takeRecords()];
        records = [];
        return all;
      };
      // An edit taken from `beforeinput`, whose `input` comes in the same task, when the browser
      // edits too (a `beforeinput` it doesn't let be cancelled): put back, never read twice.
      let taken = false;
      const beforeinput = () => {
        taken = true;
        win.setTimeout(() => (taken = false));
      };
      const input = (event: Event) => {
        // An edit in the text itself, not in a field a node view draws inside it.
        if (event.target !== view.dom) return;
        const mutations = take();
        const type = "inputType" in event ? String(event.inputType) : "";
        const composing = view.composing || ("isComposing" in event && event.isComposing === true) || type.includes("Composition");
        if (composing || !mutations.length || !view.editable) return;
        const read = taken ? [] : readMutations(view, mutations);
        revert(mutations);
        take();
        for (const tr of read) if (tr.before.eq(view.state.doc)) view.dispatch(tr);
      };
      view.dom.addEventListener("beforeinput", beforeinput, true);
      view.dom.addEventListener("input", input);
      return {
        // What React drew is the DOM to keep.
        update: () => void take(),
        destroy() {
          observer.disconnect();
          win.clearTimeout(dropping);
          view.dom.removeEventListener("beforeinput", beforeinput, true);
          view.dom.removeEventListener("input", input);
        },
      };
    },
  });
}

/** The transactions ProseMirror's observer makes of `mutations`, held rather than dispatched: React draws a dispatch at once, over the DOM the browser changed. */
function readMutations(view: EditorView, mutations: MutationRecord[]): Transaction[] {
  const held: Transaction[] = [];
  const own = Object.getOwnPropertyDescriptor(view, "dispatch");
  view.dispatch = (tr: Transaction) => void held.push(tr);
  try {
    const observer = domObserverOf(view);
    observer.queue.push(...mutations);
    observer.flush();
  } finally {
    if (own) Object.defineProperty(view, "dispatch", own);
    else Reflect.deleteProperty(view, "dispatch");
  }
  return held;
}

/** prosemirror-view's own reader of DOM changes, which its types keep internal: its queue of mutations, and the read that turns them into a transaction. */
interface DOMObserver {
  queue: MutationRecord[];
  flush(): void;
}
const domObserverOf = (view: EditorView) => (view as unknown as { domObserver: DOMObserver }).domObserver;

/** Undo `mutations`, newest first: the DOM as it was before them. */
function revert(mutations: MutationRecord[]) {
  for (const mutation of [...mutations].reverse()) {
    const { target } = mutation;
    if (mutation.type === "characterData") {
      target.nodeValue = mutation.oldValue;
      continue;
    }
    for (const node of mutation.addedNodes) if (node.parentNode === target) target.removeChild(node);
    const before = mutation.nextSibling?.parentNode === target ? mutation.nextSibling : null;
    for (const node of mutation.removedNodes) target.insertBefore(node, before);
  }
}
