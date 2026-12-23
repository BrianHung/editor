import { type EditorState, Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { createState, nodeSpecs, plugin, requestMeasure, union, ViewPlugin } from "../src";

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
