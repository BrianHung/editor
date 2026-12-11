import { Plugin, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import {
  addEffects,
  addTransactionListener,
  createState,
  defineCompartment,
  defineEffect,
  effectsOf,
  defineNodes,
  definePlugin,
  type Extension,
  onEffect,
  remote,
  type TransactionUpdate,
  transactionListeners,
  union,
} from "../src";

const nodes = defineNodes({
  doc: { content: "paragraph+" },
  paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

const ping = defineEffect<string>();

let view: EditorView | undefined;
afterEach(() => view?.destroy());

function mount(...extensions: Extension[]) {
  view = new EditorView(document.createElement("div"), { state: createState(union(nodes, ...extensions), { content: "<p>hello</p>" }) });
  return view;
}

/** Collect garbage, once what this task holds is let go (vitest runs with --expose-gc). */
async function collect() {
  await new Promise((resolve) => setTimeout(resolve, 0));
  (globalThis as { gc?: () => void }).gc?.();
}

const pinged = (state: EditorView["state"], value: string) => addEffects(state.tr, ping.of(value));

test("onEffect hears each effect once, after the view shows the transaction that carried it", () => {
  const heard: { value: string; shown: boolean }[] = [];
  const v = mount(onEffect(ping, (value, { view, state }) => heard.push({ value, shown: view.state === state })));
  v.dispatch(pinged(v.state, "a"));
  v.dispatch(v.state.tr.insertText("!"));
  v.dispatch(addEffects(v.state.tr, ping.of("b"), ping.of("c")));
  expect(heard).toEqual([
    { value: "a", shown: true },
    { value: "b", shown: true },
    { value: "c", shown: true },
  ]);
});

test("a command asked without dispatch, or a state the view never shows, tells no one", () => {
  const listener = vi.fn();
  const v = mount(transactionListeners.of(listener));
  v.state.apply(pinged(v.state, "dry run"));
  expect(listener).not.toHaveBeenCalled();
});

test("each transaction is heard once, in order, when the view is shown several at once and shown the same state again", () => {
  const updates: TransactionUpdate[] = [];
  const v = mount(transactionListeners.of((update) => updates.push(update)));
  // As React draws only the newest of several states dispatched in one task.
  const start = v.state;
  const first = start.apply(pinged(start, "a"));
  const second = first.apply(pinged(first, "b"));
  v.updateState(second);
  v.updateState(second);
  expect(updates).toHaveLength(2);
  expect(updates[0]?.startState).toBe(start);
  expect(updates[0]?.state).toBe(first);
  expect(updates[1]?.startState).toBe(first);
  expect(updates[1]?.state).toBe(second);
});

test("a state made from the shown one but never shown (a dry run) isn't heard of, before or after the one that is", () => {
  const heard: string[] = [];
  const v = mount(onEffect(ping, (value) => heard.push(value)));
  const start = v.state;
  start.apply(pinged(start, "dry run"));
  const shown = start.apply(pinged(start, "a"));
  shown.apply(pinged(shown, "another dry run"));
  v.updateState(shown.apply(pinged(shown, "b")));
  expect(heard).toEqual(["a", "b"]);
});

test("a transaction a plugin appends is heard on its own, after the one it follows", () => {
  const order: string[] = [];
  const appender = new Plugin({
    appendTransaction: (trs, _old, state) =>
      trs.some((tr) => tr.docChanged && !tr.getMeta("appended")) ? state.tr.insertText("?").setMeta("appended", true) : null,
  });
  const v = mount(
    definePlugin(appender),
    transactionListeners.of(({ tr }) => order.push(tr.getMeta("appended") ? "appended" : "typed")),
  );
  v.dispatch(v.state.tr.insertText("!"));
  expect(order).toEqual(["typed", "appended"]);
  expect(v.state.doc.textContent).toBe("!?hello");
});

test("a reconfigured view keeps hearing each transaction once, those dispatched with the change included", () => {
  const heard = vi.fn();
  const slot = defineCompartment();
  const v = mount(onEffect(ping, heard), slot.of(union()));
  const pingedState = v.state.apply(pinged(v.state, "before"));
  // A new plugin: the view makes its plugin views again.
  v.updateState(slot.reconfigure(pingedState, definePlugin(new Plugin({}))));
  v.dispatch(pinged(v.state, "after"));
  expect(heard.mock.calls.map(([value]) => value)).toEqual(["before", "after"]);
});

test("addTransactionListener hears a running view until removed, with no reconfiguring", () => {
  const v = mount();
  const plugins = v.state.plugins;
  const heard: Transaction[] = [];
  const remove = addTransactionListener(v, ({ tr }) => heard.push(tr));
  v.dispatch(pinged(v.state, "a"));
  remove();
  v.dispatch(pinged(v.state, "b"));
  expect(heard).toHaveLength(1);
  expect(v.state.plugins).toBe(plugins);
});

test("another peer's transaction is heard once where it arrives, without the effects it was dispatched with there", () => {
  const local = vi.fn();
  const all: Transaction[] = [];
  const v = mount(
    onEffect(ping, local),
    transactionListeners.of(({ tr }) => all.push(tr)),
  );
  // As a binding dispatches what another peer sent: the steps and `remote`, not that peer's effects.
  v.dispatch(addEffects(v.state.tr.insertText("!"), remote.of(true)));
  expect(all).toHaveLength(1);
  expect(local).not.toHaveBeenCalled();
});

test("a listener that throws doesn't keep the others from hearing", async () => {
  const errors: unknown[] = [];
  const queue = vi.spyOn(globalThis, "queueMicrotask").mockImplementation((run) => {
    try {
      run();
    } catch (error) {
      errors.push(error);
    }
  });
  const heard = vi.fn();
  const v = mount(
    transactionListeners.of(() => {
      throw new Error("listener");
    }),
    transactionListeners.of(heard),
  );
  v.dispatch(pinged(v.state, "a"));
  queue.mockRestore();
  expect(heard).toHaveBeenCalledTimes(1);
  expect(errors).toHaveLength(1);
});

test("a controller outside any view listens through its extension: every view made from it is heard, with no view to attach to", () => {
  // As an app's controller does: one set of its own listeners, fed by a facet input in the editor's extension.
  const heard: string[] = [];
  const controller = { extension: transactionListeners.of(({ tr }) => heard.push(...effectsOf(tr, ping))) };
  const first = mount(controller.extension);
  first.dispatch(pinged(first.state, "one"));
  first.destroy();
  // A new view (the editor remounted): nothing to re-attach.
  const second = mount(controller.extension);
  second.dispatch(pinged(second.state, "two"));
  expect(heard).toEqual(["one", "two"]);
});

test("without a view, a state holds neither the states before it nor their transactions", async () => {
  // A server or an agent: states made one after another, none of them shown.
  let state = createState(nodes, { content: "<p>hello</p>" });
  const first = new WeakRef(state);
  const firstTr = new WeakRef(state.tr.insertText("!"));
  state = state.apply(firstTr.deref() ?? state.tr);
  for (let i = 1; i < 500; i++) state = state.apply(state.tr.insertText("!"));
  await collect();
  expect(state.doc.textContent).toBe(`${"!".repeat(500)}hello`);
  expect(first.deref()).toBeUndefined();
  expect(firstTr.deref()).toBeUndefined();
});

test("a view told of its transactions lets go of them: the states before the one it shows aren't kept", async () => {
  const v = mount(transactionListeners.of(() => {}));
  // Not the first: the view keeps the state it was made with in its props.
  v.dispatch(v.state.tr.insertText("!"));
  const before = new WeakRef(v.state);
  for (let i = 0; i < 10; i++) v.dispatch(v.state.tr.insertText("!"));
  await collect();
  expect(before.deref()).toBeUndefined();
});
