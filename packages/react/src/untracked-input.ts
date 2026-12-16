import { enter, redo, undo } from "@editor-components/core";
import { type Command, Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * Edits the browser makes to the text itself, with no `beforeinput` to take them from:
 * `document.execCommand`, as autofill, some input methods and extensions type. react-prosemirror
 * takes every edit from `beforeinput` and lets React draw it, so its view watches no mutations. An
 * edit like this would miss the state, and leave the DOM no longer the one React drew: the next
 * change React makes to that block throws (`removeChild` of the `<br>` the browser took out of an
 * empty paragraph). This reads the edit as ProseMirror's own observer would, input rules and all,
 * puts back the DOM React drew, then applies the edit, which React draws. An edit the read can't
 * see (text beside a widget, a line the browser adds outside a code block's text) is applied as
 * the input says: its text typed, or Enter pressed, where the cursor is. An undo or redo is never
 * read: the browser's undo stack holds its own edits, which were all put back, so what it replays
 * is DOM React has since redrawn. It is the editor's, through its `undo` and `redo`.
 */
export function untrackedInput(): Plugin {
  return new Plugin({
    view(view) {
      const win = view.dom.ownerDocument.defaultView ?? globalThis.window;
      // When the observer handed each batch over, on the clock events are stamped with. The browser's
      // edit is handed over once its `input` is made; a batch from before then is React drawing in an
      // earlier task (a widget it mounts after the commit), which a timer can't be trusted to have
      // dropped yet: a script may edit in the very next task.
      const stamp = () => new win.Event("").timeStamp;
      let batches: { at: number; records: MutationRecord[] }[] = [];
      let dropping = 0;
      const observer = new win.MutationObserver((records) => {
        batches.push({ at: stamp(), records });
        dropping ||= win.setTimeout(() => {
          batches = [];
          dropping = 0;
        });
      });
      observer.observe(view.dom, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
      const take = (since = Number.POSITIVE_INFINITY) => {
        const all = [...batches.flatMap((batch) => (batch.at >= since ? batch.records : [])), ...observer.takeRecords()];
        batches = [];
        return all;
      };
      // An edit taken from `beforeinput` that the browser makes too (one it doesn't let be
      // cancelled), whose `input` follows at once: put back, never read twice. A cancelled one made no edit.
      let before: Event | null = null;
      const beforeinput = (event: Event) => void (before = event);
      const input = (event: Event) => {
        const taken = before !== null && !before.defaultPrevented;
        before = null;
        // An edit in the text itself, not in a field a node view draws inside it.
        if (event.target !== view.dom) return;
        const mutations = take(event.timeStamp);
        const type = "inputType" in event ? String(event.inputType) : "";
        const composing = view.composing || ("isComposing" in event && event.isComposing === true) || type.includes("Composition");
        if (composing || !mutations.length || !view.editable) return;
        const read = taken || type.startsWith("history") ? [] : readMutations(view, mutations);
        revert(mutations);
        take();
        const data = "data" in event && typeof event.data === "string" ? event.data : null;
        if (taken || (!read.some((tr) => tr.docChanged) && replay(view, type, data))) return;
        for (const tr of read) if (tr.before.eq(view.state.doc)) view.dispatch(tr);
      };
      view.dom.addEventListener("beforeinput", beforeinput);
      view.dom.addEventListener("input", input);
      return {
        // What React drew is the DOM to keep.
        update: () => void take(),
        destroy() {
          observer.disconnect();
          win.clearTimeout(dropping);
          view.dom.removeEventListener("beforeinput", beforeinput);
          view.dom.removeEventListener("input", input);
        },
      };
    },
  });
}

/**
 * The transactions ProseMirror's observer makes of `mutations`, held rather than dispatched: React
 * draws a dispatch at once, over the DOM the browser changed. Its selection is held too: the
 * observer would put the state's selection, from before the edit, into the DOM the edit changed,
 * at offsets that may no longer be there.
 */
function readMutations(view: EditorView, mutations: MutationRecord[]): Transaction[] {
  const held: Transaction[] = [];
  const { domObserver, domSel } = internalsOf(view);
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

/**
 * An edit the read couldn't see, made at the selection as the editor would make it: text through
 * `handleTextInput`, so input rules run; a paragraph, an undo or a redo through the named command,
 * so it is the editor's history that steps, whatever keys an app bound them to.
 */
function replay(view: EditorView, type: string, data: string | null): boolean {
  if (type === "insertText" && data) {
    const { from, to } = view.state.selection;
    const typed = () => view.state.tr.insertText(data, from, to);
    if (!view.someProp("handleTextInput", (f) => f(view, from, to, data, typed))) view.dispatch(typed().scrollIntoView());
    return true;
  }
  if (type === "insertLineBreak") {
    // No one command makes a line break (a hard break's, the composer's and an equation's each bind
    // Shift-Enter), so it is the key, which needs no modifier and so no test of the platform.
    const win = view.dom.ownerDocument.defaultView ?? globalThis.window;
    const event = new win.KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, shiftKey: true, cancelable: true });
    view.someProp("handleKeyDown", (f) => f(view, event));
    return true;
  }
  const command = commands[type];
  if (!command) return false;
  command(view.state, view.dispatch, view);
  return true;
}

/** The command each input that isn't text replays. */
const commands: Readonly<Partial<Record<string, Command>>> = { insertParagraph: enter, historyUndo: undo, historyRedo: redo };

/** prosemirror-view's own reader of DOM changes and its record of the DOM selection, which its types keep internal: the queue of mutations and the read that turns them into a transaction, and the write of the state's selection into the DOM. */
interface Internals {
  domObserver: { queue: MutationRecord[]; flush(): void };
  domSel: { sync(force?: boolean): void };
}
const internalsOf = (view: EditorView) => view as unknown as Internals;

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
