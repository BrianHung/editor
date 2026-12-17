import { type EditorState, Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { createState, defineNodes, definePlugin, union, ViewPlugin } from "../src";

const nodes = defineNodes({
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

const counter = ViewPlugin.define(() => new Counter());
const plugin = new Plugin({ view: counter.view });
const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));

function view() {
  return new EditorView(document.createElement("div"), { state: createState(union(nodes, definePlugin(plugin))) });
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

test("the instance is kept through a reconfigure, and shown the state it missed", async () => {
  const v = view();
  const before = counter.get(v);
  const start = v.state;
  v.updateState(v.state.reconfigure({ plugins: [...v.state.plugins, new Plugin({})] }));
  await tick();
  expect(counter.get(v)).toBe(before);
  expect(before?.destroyed).toBe(false);
  expect(before?.updates).toEqual([start]);
  v.dispatch(v.state.tr.insertText("a"));
  expect(before?.updates).toHaveLength(2);
  v.destroy();
});

test("it is destroyed once the editor is gone, or the plugin taken out", async () => {
  const v = view();
  const first = counter.get(v);
  v.updateState(v.state.reconfigure({ plugins: [] }));
  expect(counter.get(v)).toBeNull();
  await tick();
  expect(first?.destroyed).toBe(true);

  const w = view();
  const second = counter.get(w);
  w.destroy();
  await tick();
  expect(second?.destroyed).toBe(true);
});

test("asked for before its plugin's view is made, as a React part's effect asks, the instance is there, and the view takes it", () => {
  let early: Counter | null = null;
  const asks = new Plugin({
    view(view) {
      early = counter.get(view);
      return {};
    },
  });
  const v = new EditorView(document.createElement("div"), { state: createState(union(nodes, definePlugin([asks, plugin]))) });
  expect(early).toBeInstanceOf(Counter);
  expect(counter.get(v)).toBe(early);
  v.dispatch(v.state.tr.insertText("a"));
  expect(early!.updates).toHaveLength(1);
  v.destroy();
});

test("after its editor is destroyed, asking gives null, not a new instance", async () => {
  const v = view();
  const first = counter.get(v);
  v.destroy();
  await tick();
  expect(first?.destroyed).toBe(true);
  expect(counter.get(v)).toBeNull();
  expect(counter.get(v)).toBeNull();
});

test("a view that makes the plugin's view again after being destroyed, as react-prosemirror's remount does, gets a new instance", async () => {
  const v = view();
  const first = counter.get(v);
  v.destroy();
  await tick();
  expect(counter.get(v)).toBeNull();
  // What a view does when it makes its plugin views (react-prosemirror's, reused after a StrictMode unmount).
  const held = counter.view(v);
  const second = counter.get(v);
  expect(second).toBeInstanceOf(Counter);
  expect(second).not.toBe(first);
  held.destroy?.();
  await tick();
  expect(second?.destroyed).toBe(true);
});

test("a plugin passed to the view itself, not through the state, is found too", async () => {
  const v = new EditorView(document.createElement("div"), { state: createState(nodes), plugins: [plugin] });
  const own = counter.get(v);
  expect(own).toBeInstanceOf(Counter);
  v.dispatch(v.state.tr.insertText("a"));
  expect(own?.updates).toHaveLength(1);
  v.setProps({ plugins: [] });
  expect(counter.get(v)).toBeNull();
  await tick();
  expect(own?.destroyed).toBe(true);
  v.destroy();
});
