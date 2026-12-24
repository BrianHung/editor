import { stateOf } from "@editor-components/test-utils";
import { Plugin, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import {
  announce,
  Compartment,
  correction,
  StateEffect,
  type Extension,
  nodeSpecs,
  effectListener,
  plugin,
  transactionListener,
  type TransactionUpdate,
  union,
} from "../src";
import { addTransactionListener, dispatchTransaction, remoteEffect, settle } from "../src/binding";

import { recordTransactions } from "../src/view";

const nodes = nodeSpecs.of({
  doc: { content: "paragraph+" },
  paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

const ping = StateEffect.define<string>({ name: "ping" });

let view: EditorView | undefined;
afterEach(() => view?.destroy());

function mount(...extensions: Extension[]) {
  view = new EditorView(document.createElement("div"), { state: stateOf(union(nodes, ...extensions), ({ doc, p }) => doc(p("hello"))), dispatchTransaction });
  return view;
}

/** Collect garbage, once what this task holds is let go (vitest runs with --expose-gc). */
async function collect() {
  await new Promise((resolve) => setTimeout(resolve, 0));
  (globalThis as { gc?: () => void }).gc?.();
}

const pinged = (state: EditorView["state"], value: string) => StateEffect.add(state.tr, ping.of(value));

test("effectListener hears each effect once, after drawing", () => {
  // effectListener hears each effect once, after the view shows the transaction that carried it
  const heard: { value: string; shown: boolean }[] = [];
  const v = mount(effectListener(ping, (value, { view, state }) => heard.push({ value, shown: view.state === state })));
  v.dispatch(pinged(v.state, "a"));
  v.dispatch(v.state.tr.insertText("!"));
  v.dispatch(StateEffect.add(v.state.tr, ping.of("b"), ping.of("c")));
  expect(heard).toEqual([
    { value: "a", shown: true },
    { value: "b", shown: true },
    { value: "c", shown: true },
  ]);
});

test("dry runs and unshown states tell no one", () => {
  const listener = vi.fn();
  const v = mount(transactionListener.of(listener));
  v.state.apply(pinged(v.state, "dry run"));
  expect(listener).not.toHaveBeenCalled();
});

/** Apply `tr` as a view whose state is kept elsewhere does (React's): recorded, not yet shown. */
function applyLogged(v: EditorView, state: EditorView["state"], tr: Transaction) {
  const applied = state.applyTransaction(tr);
  recordTransactions(v, state, applied);
  return applied.state;
}

test("each dispatch is heard once, in order", () => {
  // each dispatch is heard once, in order, when the view is shown several at once and shown the same state again
  const updates: TransactionUpdate[] = [];
  const v = mount(transactionListener.of((update) => updates.push(update)));
  // As React draws only the newest of several states dispatched in one task.
  const start = v.state;
  const first = applyLogged(v, start, pinged(start, "a"));
  const second = applyLogged(v, first, pinged(first, "b"));
  v.updateState(second);
  v.updateState(second);
  expect(updates.map(({ startState, state, untracked }) => ({ startState, state, untracked }))).toEqual([
    { startState: start, state: first, untracked: false },
    { startState: first, state: second, untracked: false },
  ]);
});

test("a dry-run state is never heard", () => {
  // a state made from the shown one but never dispatched (a dry run) isn't heard of, before or after the one that is
  const heard: string[] = [];
  const v = mount(effectListener(ping, (value) => heard.push(value)));
  const start = v.state;
  start.apply(pinged(start, "dry run"));
  const shown = applyLogged(v, start, pinged(start, "a"));
  shown.apply(pinged(shown, "another dry run"));
  v.updateState(applyLogged(v, shown, pinged(shown, "b")));
  expect(heard).toEqual(["a", "b"]);
});

test("an unrecorded state is heard as untracked", () => {
  // a state given the view without being recorded is heard of as a gap, between the two states
  const updates: TransactionUpdate[] = [];
  const v = mount(transactionListener.of((update) => updates.push(update)));
  const start = v.state;
  const skipped = start.apply(start.tr.insertText("!"));
  const next = applyLogged(v, skipped, pinged(skipped, "a"));
  v.updateState(next);
  expect(updates.map(({ startState, state, untracked, transactions }) => ({ startState, state, untracked, count: transactions.length }))).toEqual([
    { startState: start, state: skipped, untracked: true, count: 0 },
    { startState: skipped, state: next, untracked: false, count: 1 },
  ]);
});

test("dispatches beyond the log's size become one untracked update", () => {
  // more dispatches before a draw than the log keeps: the oldest are one untracked update, never lost silently
  const updates: TransactionUpdate[] = [];
  const heard: string[] = [];
  const v = mount(
    transactionListener.of((update) => updates.push(update)),
    effectListener(ping, (value) => heard.push(value)),
  );
  const start = v.state;
  let state = start;
  for (let i = 0; i < 150; i++) state = applyLogged(v, state, pinged(state, String(i)));
  v.updateState(state);
  expect(updates[0]?.untracked).toBe(true);
  expect(updates[0]?.startState).toBe(start);
  expect(updates.slice(1).every((update) => !update.untracked)).toBe(true);
  expect(updates).toHaveLength(101);
  expect(heard).toEqual(Array.from({ length: 100 }, (_, i) => String(i + 50)));
});

test("an appended transaction is heard after its root", () => {
  const order: string[] = [];
  const appender = new Plugin({
    appendTransaction: (trs, _old, state) =>
      trs.some((tr) => tr.docChanged && !tr.getMeta("appended")) ? state.tr.insertText("?").setMeta("appended", true) : null,
  });
  const v = mount(
    plugin.of(appender),
    transactionListener.of(({ transactions }) => order.push(...transactions.map((tr) => (tr.getMeta("appended") ? "appended" : "typed")))),
  );
  v.dispatch(v.state.tr.insertText("!"));
  expect(order).toEqual(["typed", "appended"]);
  expect(v.state.doc.textContent).toBe("!?hello");
});

test("a reconfigured view hears each transaction once", () => {
  // a reconfigured view keeps hearing each transaction once, those dispatched with the change included
  const heard = vi.fn();
  const slot = Compartment.define("slot");
  const v = mount(effectListener(ping, heard), slot.of(union()));
  const pingedState = applyLogged(v, v.state, pinged(v.state, "before"));
  // A new plugin: the view makes its plugin views again.
  v.updateState(settle(applyLogged(v, pingedState, StateEffect.add(pingedState.tr, slot.reconfigure(plugin.of(new Plugin({})))))));
  v.dispatch(pinged(v.state, "after"));
  expect(heard.mock.calls.map(([value]) => value)).toEqual(["before", "after"]);
});

test("addTransactionListener hears until removed", () => {
  const v = mount();
  const plugins = v.state.plugins;
  const heard: Transaction[] = [];
  const remove = addTransactionListener(v, ({ transactions }) => heard.push(...transactions));
  v.dispatch(pinged(v.state, "a"));
  remove();
  v.dispatch(pinged(v.state, "b"));
  expect(heard).toHaveLength(1);
  expect(v.state.plugins).toBe(plugins);
});

test("a peer transaction is heard once, without its effects", () => {
  // another peer's transaction is heard once where it arrives, without the effects it was dispatched with there
  const local = vi.fn();
  const all: Transaction[] = [];
  const v = mount(
    effectListener(ping, local),
    transactionListener.of(({ transactions }) => all.push(...transactions)),
  );
  // As a binding dispatches what another peer sent: the steps and `remoteEffect`, not that peer's effects.
  v.dispatch(StateEffect.add(v.state.tr.insertText("!"), remoteEffect.of(true)));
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
    transactionListener.of(() => {
      throw new Error("listener");
    }),
    transactionListener.of(heard),
  );
  v.dispatch(pinged(v.state, "a"));
  queue.mockRestore();
  expect(heard).toHaveBeenCalledTimes(1);
  expect(errors).toHaveLength(1);
});

test("a controller listens to every view through its extension", () => {
  // a controller outside any view listens through its extension: every view made from it is heard, with no view to attach to
  // As an app's controller does: one set of its own listeners, fed by a facet input in the editor's extension.
  const heard: string[] = [];
  const controller = { extension: transactionListener.of(({ transactions }) => heard.push(...transactions.flatMap((tr) => StateEffect.valuesOf(tr, ping)))) };
  const first = mount(controller.extension);
  first.dispatch(pinged(first.state, "one"));
  first.destroy();
  // A new view (the editor remounted): nothing to re-attach.
  const second = mount(controller.extension);
  second.dispatch(pinged(second.state, "two"));
  expect(heard).toEqual(["one", "two"]);
});

test("without a view a state keeps no history of states", async () => {
  // without a view, a state holds neither the states before it nor their transactions
  // A server or an agent: states made one after another, none of them shown.
  let state = stateOf(nodes, ({ doc, p }) => doc(p("hello")));
  const first = new WeakRef(state);
  const firstTr = new WeakRef(state.tr.insertText("!"));
  state = state.apply(firstTr.deref() ?? state.tr);
  for (let i = 1; i < 500; i++) state = state.apply(state.tr.insertText("!"));
  await collect();
  expect(state.doc.textContent).toBe(`${"!".repeat(500)}hello`);
  expect(first.deref()).toBeUndefined();
  expect(firstTr.deref()).toBeUndefined();
});

test("a view releases the states before the one it shows", async () => {
  // a view told of its transactions lets go of them: the states before the one it shows aren't kept
  const v = mount(transactionListener.of(() => {}));
  // Not the first: the view keeps the state it was made with in its props.
  v.dispatch(v.state.tr.insertText("!"));
  const before = new WeakRef(v.state);
  for (let i = 0; i < 10; i++) v.dispatch(v.state.tr.insertText("!"));
  await collect();
  expect(before.deref()).toBeUndefined();
});

test("a correction joins its edit and skips a peer's", () => {
  // Every paragraph ends in "!": the correction adds it after the edit that typed without it, in state.apply.
  const exclaim = correction.of((tr) => {
    if (!tr.docChanged || tr.doc.textContent.endsWith("!")) return;
    tr.insertText("!", tr.doc.content.size - 1);
  });
  const heard: number[] = [];
  const v = mount(
    exclaim,
    transactionListener.of(({ transactions }) => heard.push(transactions.length)),
  );
  v.dispatch(v.state.tr.insertText("o", 6));
  expect(v.state.doc.textContent).toBe("helloo!");
  v.dispatch(StateEffect.add(v.state.tr.insertText("x", 1), remoteEffect.of(true)));
  v.dispatch(StateEffect.add(v.state.tr.delete(8, 9), remoteEffect.of(true)));
  expect(v.state.doc.textContent).toBe("xhelloo");
  expect(heard).toEqual([2, 1, 1]);
  // Applied without the view's dispatch, as a test or a server does: corrected all the same.
  const applied = v.state.apply(v.state.tr.insertText("y", 1));
  expect(applied.doc.textContent).toBe("yxhelloo!");
});

test("announce is said from the view's own live region", () => {
  // announce is said from a polite live region the view owns: each dispatch's announcements in place of the last, an empty one clears them, and the region goes with the view
  const view = mount();
  const region = () => view.dom.ownerDocument.querySelector("[data-slot=editor-announcer]");
  expect(region()?.getAttribute("role")).toBe("status");
  view.dispatch(StateEffect.add(view.state.tr, announce.of("Folded"), announce.of("3 lines")));
  expect([...(region()?.children ?? [])].map((line) => line.textContent)).toEqual(["Folded", "3 lines"]);
  view.dispatch(StateEffect.add(view.state.tr, announce.of("Folded")));
  expect(region()?.textContent).toBe("Folded");
  view.dispatch(StateEffect.add(view.state.tr, announce.of("")));
  expect(region()?.textContent).toBe("");
  view.destroy();
  expect(region()).toBeNull();
});
