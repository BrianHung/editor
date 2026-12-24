import { EditorState, Plugin, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test, afterEach, describe } from "vitest";
import { createState, nodeSpecs, plugin, requestMeasure, union, ViewPlugin, isComposingKey, watchCompositions } from "../src";
import { stateOf } from "@editor-components/test-utils";
import { Schema } from "prosemirror-model";
import { readMutations } from "../src/view-internals";

const nodes = nodeSpecs.of({
  doc: { content: "paragraph+" },
  paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

/** A plugin view that counts what it saw. */
class Counter {
  updates: EditorState[] = [];
  destroyed = false;
  update(_view: EditorView, prev: EditorState) {
    this.updates.push(prev);
  }
  destroy() {
    this.destroyed = true;
  }
}

const counter = ViewPlugin.define(() => new Counter(), { name: "counter" });
// The view plugin in a plugin of one's own, given to a view directly.
const counted = new Plugin({ view: counter.view });

function view() {
  return new EditorView(document.createElement("div"), { state: createState(union(nodes, counter)) });
}

test("each editor has its own instance, reached from its view", () => {
  const a = view();
  const b = view();
  const ofA = counter.get(a);
  expect(ofA).toBeInstanceOf(Counter);
  expect(counter.get(b)).not.toBe(ofA);
  a.destroy();
  b.destroy();
});

test("the instance survives reconfigure and catches up", () => {
  const v = view();
  const before = counter.get(v);
  const start = v.state;
  v.updateState(v.state.reconfigure({ plugins: [...v.state.plugins, new Plugin({})] }));
  expect(counter.get(v)).toBe(before);
  expect(before?.destroyed).toBe(false);
  expect(before?.updates).toEqual([start]);
  v.dispatch(v.state.tr.insertText("a"));
  expect(before?.updates).toHaveLength(2);
  v.destroy();
});

test("destroyed with the editor or when its plugin goes", () => {
  const v = view();
  const first = counter.get(v);
  v.updateState(v.state.reconfigure({ plugins: [] }));
  expect(counter.get(v)).toBeNull();
  expect(first?.destroyed).toBe(true);

  const w = view();
  const second = counter.get(w);
  w.destroy();
  expect(second?.destroyed).toBe(true);
});

test("asked before its view exists, the instance is there", () => {
  // asked for before its plugin's view is made, as a React part's effect asks, the instance is there, and the view takes it
  let early: Counter | null = null;
  const asks = new Plugin({
    view(view) {
      early = counter.get(view);
      return {};
    },
  });
  const v = new EditorView(document.createElement("div"), { state: createState(union(nodes, plugin.of(asks), counter)) });
  expect(early).toBeInstanceOf(Counter);
  expect(counter.get(v)).toBe(early);
  v.dispatch(v.state.tr.insertText("a"));
  expect(early!.updates).toHaveLength(1);
  v.destroy();
});

test("after destroy, asking gives null", () => {
  const v = view();
  const first = counter.get(v);
  v.destroy();
  expect(first?.destroyed).toBe(true);
  expect(counter.get(v)).toBeNull();
  expect(counter.get(v)).toBeNull();
});

test("a remounted view gets a new instance", () => {
  // a view that makes the plugin's view again after being destroyed, as react-prosemirror's remount does, gets a new instance
  const v = view();
  const first = counter.get(v);
  v.destroy();
  expect(counter.get(v)).toBeNull();
  // What a view does when it makes its plugin views (react-prosemirror's, reused after a StrictMode unmount).
  const held = counter.view(v);
  const second = counter.get(v);
  expect(second).toBeInstanceOf(Counter);
  expect(second).not.toBe(first);
  held.destroy?.();
  expect(second?.destroyed).toBe(true);
});

test("a plugin passed to the view directly is found", () => {
  const v = new EditorView(document.createElement("div"), { state: createState(nodes), plugins: [counted] });
  const own = counter.get(v);
  expect(own).toBeInstanceOf(Counter);
  v.dispatch(v.state.tr.insertText("a"));
  expect(own?.updates).toHaveLength(1);
  v.setProps({ plugins: [] });
  expect(counter.get(v)).toBeNull();
  expect(own?.destroyed).toBe(true);
  v.destroy();
});

test("a measure reads every request before it writes, once per key", () => {
  const v = view();
  const log: string[] = [];
  const ask = (name: string, key?: string) => requestMeasure(v, { key, read: () => log.push(`read ${name}`), write: () => log.push(`write ${name}`) });
  ask("a", "same");
  ask("b");
  ask("c", "same");
  requestMeasure.flush(v);
  expect(log).toEqual(["read c", "read b", "write c", "write b"]);
  v.destroy();
});

test("a destroyed view measures nothing", () => {
  const v = view();
  let read = false;
  requestMeasure(v, { read: () => (read = true) });
  v.destroy();
  requestMeasure.flush(v);
  expect(read).toBe(false);
});

describe("clicks", () => {
  const extension = union(
    nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} }),
    // jsdom has no layout to scroll by.
    plugin.of(new Plugin({ props: { handleScrollToSelection: () => true } })),
  );

  const press = (view: EditorView, detail: number) => {
    for (const type of ["mousedown", "mouseup"]) view.dom.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, detail, clientX: 10, clientY: 10 }));
  };

  const rects = Range.prototype.getClientRects;
  afterEach(() => {
    Range.prototype.getClientRects = rects;
  });

  test("a fresh first click after a double click is single", () => {
    // a press the browser counts as a first click is a single click, though it follows a double click on the same spot
    // jsdom has no layout: a press lands in "word", and a selection has no boxes.
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
    const view = new EditorView(document.body.appendChild(document.createElement("div")), {
      state: stateOf(extension, ({ doc, p }) => doc(p("one word here"))),
    });
    view.posAtCoords = () => ({ pos: 7, inside: 0, affinity: 0 });

    press(view, 1);
    press(view, 2);
    expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe("word");
    // A click elsewhere (a toolbar's button) came between, so the browser starts its count again.
    press(view, 1);
    expect([view.state.selection.from, view.state.selection.to]).toEqual([7, 7]);
    view.destroy();
  });
});

describe("composing keys", () => {
  // What a text field outside the editor (a link's, an equation's) asks before it takes Enter. jsdom
  // says it is Safari, whose Enter that commits Japanese, Chinese or Korean text comes after
  // `compositionend`, as keyCode 229 or as a plain Enter.
  test("a key is the IME's while composing and one key after", () => {
    // a key is the IME's while it composes, as keyCode 229, and for the first key after the composition ends, whoever asks
    const field = document.body.appendChild(document.createElement("input"));
    watchCompositions(document);
    const enter = (init: KeyboardEventInit & { keyCode?: number } = {}) => {
      const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init });
      if (init.keyCode !== undefined) Object.defineProperty(event, "keyCode", { value: init.keyCode });
      field.dispatchEvent(event);
      return event;
    };
    expect(isComposingKey(enter())).toBe(false);
    expect(isComposingKey(enter({ isComposing: true }))).toBe(true);
    expect(isComposingKey(enter({ keyCode: 229 }))).toBe(true);
    field.dispatchEvent(new CompositionEvent("compositionend", { data: "日本", bubbles: true }));
    const commit = enter();
    // The app's handler and the part's both ask of the one event, and agree.
    expect([isComposingKey(commit), isComposingKey(commit)]).toEqual([true, true]);
    // The next Enter is the field's.
    expect(isComposingKey(enter())).toBe(false);
    field.remove();
  });
});

describe("focus and selection", () => {
  const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} } });

  /**
   * Holds `selectionchange` back from the view until the returned release, as a busy browser does: it runs
   * a key's default action at once, but the event that reports the new selection waits its turn behind
   * timers already due.
   */
  function holdSelectionChange(): () => void {
    let held = false;
    const hold = (event: Event) => {
      event.stopImmediatePropagation();
      held = true;
    };
    document.addEventListener("selectionchange", hold, { capture: true });
    return () => {
      document.removeEventListener("selectionchange", hold, { capture: true });
      if (held) document.dispatchEvent(new Event("selectionchange"));
    };
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  // prosemirror-view before 1.42.9 wrote its own selection back 20ms after focus whenever the browser's
  // differed, so a key that moved the selection in that time was undone before the view read it.
  test("a keyboard selection made on refocus is kept", async () => {
    const doc = schema.node("doc", null, [schema.node("paragraph", null, schema.text("Escape the card"))]);
    const mount = document.body.appendChild(document.createElement("div"));
    // jsdom focuses only what has a tabindex.
    const view = new EditorView(mount, {
      state: EditorState.create({ doc, selection: TextSelection.create(doc, 1, 16) }),
      attributes: { tabindex: "0" },
    });
    const toolbar = document.body.appendChild(document.createElement("button"));
    view.focus();
    await settle();

    // Into a toolbar and, with Escape, back to the text.
    toolbar.focus();
    view.focus();

    // Shift+ArrowLeft on a busy page: the browser moves the selection, and the view hears of it only after
    // its focus handler's timer (20ms) has run.
    const selection = document.getSelection();
    const text = view.dom.querySelector("p")?.firstChild;
    if (!selection || !text) throw new Error("the paragraph's text and the document's selection exist");
    const release = holdSelectionChange();
    selection.extend(text, 14);
    await settle();
    release();

    expect([view.state.selection.from, view.state.selection.to]).toEqual([1, 15]);
    expect(selection.toString()).toBe("Escape the car");
    view.destroy();
    mount.remove();
    toolbar.remove();
  });
});

describe("reading the DOM's edits", () => {
  const extension = nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

  /** A view whose own observer is off, as one whose DOM a binding draws, and an edit to its text it didn't see. */
  function edited() {
    const view = new EditorView(document.body.appendChild(document.createElement("div")), { state: stateOf(extension, ({ doc, p }) => doc(p("hello"))) });
    const dispatched: unknown[] = [];
    view.setProps({ dispatchTransaction: (tr) => void dispatched.push(tr) });
    const observer = new MutationObserver(() => {});
    observer.observe(view.dom, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
    const text = view.dom.querySelector("p")?.firstChild;
    if (text) text.nodeValue = "hello!";
    const mutations = observer.takeRecords();
    observer.disconnect();
    return { view, dispatched, mutations };
  }

  test("unobserved edits are read into held transactions", () => {
    // an edit the view didn't observe is read into transactions that are held, not dispatched
    const { view, dispatched, mutations } = edited();
    const read = readMutations(view, mutations);
    expect(read?.map((tr) => tr.doc.textContent)).toEqual(["hello!"]);
    expect(dispatched).toEqual([]);
    expect(view.state.doc.textContent).toBe("hello");
    view.destroy();
  });

  test("a view with readDOMChange is read through it", () => {
    const { view, dispatched, mutations } = edited();
    const given: (readonly MutationRecord[])[] = [];
    Object.assign(view, {
      readDOMChange(records: readonly MutationRecord[]) {
        given.push(records);
        view.dispatch(view.state.tr.insertText("!"));
      },
    });
    const read = readMutations(view, mutations);
    expect(given).toEqual([mutations]);
    expect(read).toHaveLength(1);
    expect(dispatched).toEqual([]);
    view.destroy();
  });
});
