import { stateOf } from "@editor-components/test-utils";
import { Plugin, PluginKey } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { changeListener, isChangeCanceled, nodeSpecs, plugin, StateEffect, union, ViewPlugin } from "../src";
import { effectValues } from "../src/transaction";
import { applyDispatch, dispatchTransaction } from "../src/binding";

// A feature's value, kept in its plugin's state: a count its effect sets.
const count = StateEffect.define<number>({ name: "count" });
const key = new PluginKey<number>("count");
const counted = plugin.of(
  new Plugin({
    key,
    state: {
      init: () => 0,
      apply: (tr, value) => (isChangeCanceled(tr, key) ? value : (effectValues(tr, count).at(-1) ?? value)),
    },
  }),
);
const nodes = nodeSpecs.of({
  doc: { content: "paragraph+" },
  paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});
const countOf = (view: EditorView) => key.getState(view.state);

let view: EditorView | null = null;
afterEach(() => {
  view?.destroy();
  view = null;
});

/** A view with `listeners` on the count, highest precedence first, each told what it hears in `heard`. */
function counting(heard: string[], refuse: (value: number) => boolean, more = union()) {
  const extension = union(
    nodes,
    counted,
    changeListener(
      key,
      (state) => key.getState(state),
      (value, details) => {
        heard.push(`first ${value}`);
        if (refuse(value)) details.cancel();
      },
    ),
    changeListener(
      key,
      (state) => key.getState(state),
      (value) => void heard.push(`second ${value}`),
    ),
    more,
  );
  view = new EditorView(document.createElement("div"), { state: stateOf(extension, ({ doc, p }) => doc(p("one"))), dispatchTransaction });
  return view;
}

test("a canceled change is heard by no listener after the one that canceled it, and never applied", () => {
  const heard: string[] = [];
  const seen: number[] = [];
  // A plugin view sees every state the view shows: none with the canceled value.
  const watcher = ViewPlugin.define((v) => ({ update: () => void seen.push(key.getState(v.state) ?? -1) }), { name: "watcher" });
  const view = counting(heard, (value) => value === 2, watcher);
  view.dispatch(StateEffect.add(view.state.tr, count.of(1)));
  view.dispatch(StateEffect.add(view.state.tr, count.of(2)));
  expect(countOf(view)).toBe(1);
  expect(heard).toEqual(["first 1", "second 1", "first 2"]);
  expect(seen).toEqual([1]);
});

test("in an edit, cancel keeps the edit and leaves out only the feature's change", () => {
  const heard: string[] = [];
  const view = counting(heard, () => true);
  view.dispatch(StateEffect.add(view.state.tr.insertText("!", 4), count.of(5)));
  expect(view.state.doc.textContent).toBe("one!");
  expect(countOf(view)).toBe(0);
  expect(heard).toEqual(["first 5"]);
});

test("the dispatcher's own listener hears last, and never a canceled change", () => {
  const heard: string[] = [];
  const view = counting(heard, (value) => value === 2);
  const told: number[] = [];
  const onChange = ({ state }: { state: typeof view.state }) => void told.push(key.getState(state) ?? -1);
  for (const value of [1, 2, 3]) {
    const applied = applyDispatch(view.state, StateEffect.add(view.state.tr, count.of(value)), { onChange });
    if (applied) view.updateState(applied.state);
  }
  expect(told).toEqual([1, 3]);
  // `onChange` refusing it is the same refusal.
  const refused = applyDispatch(view.state, StateEffect.add(view.state.tr, count.of(4)), { onChange: (_, details) => details.cancel() });
  expect(refused).toBeNull();
  expect(countOf(view)).toBe(3);
});

test("a listener that dispatches is told why it can't", () => {
  const view = counting(
    [],
    () => false,
    changeListener(
      key,
      (state) => key.getState(state),
      () => view.dispatch(view.state.tr),
    ),
  );
  expect(() => view.dispatch(StateEffect.add(view.state.tr, count.of(1)))).toThrow(expect.objectContaining({ code: "core/dispatch-in-listener" }));
});
