import { basicSetup } from "@editor-components/basic";
import { Compartment, createState, StateEffect, parseContent, plugin, undo, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { prosemirrorToYXmlFragment } from "y-prosemirror";
import * as Y from "yjs";
import { yjsSync, yjsUndo } from "../src/yjs";

const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// A compartment filled or emptied (a connection turned on or off) gives the state new plugins, and
// ProseMirror draws every plugin view anew. y-prosemirror's undo view destroyed its undo manager as
// it went, so ⌘Z never took anything back in that editor again.
test("Yjs undo keeps working after the editor is reconfigured", async () => {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment("pm");
  const network = Compartment.define("network");
  const extension = union(basicSetup(), yjsSync(fragment), yjsUndo(), network.of(union()));
  prosemirrorToYXmlFragment(parseContent(createState(extension).schema, "<p>Hello</p>"), fragment);
  const view = new EditorView(document.createElement("div"), { state: createState(extension), dispatchTransaction });
  views.push(view);
  await settle();
  const before = view.state.plugins;
  view.dispatch(StateEffect.add(view.state.tr, network.reconfigure(plugin.of(new Plugin({})))));
  expect(view.state.plugins).not.toBe(before);
  await settle();
  view.dispatch(view.state.tr.insertText(" world", 6));
  await settle();
  expect(view.state.doc.textContent).toBe("Hello world");
  expect(undo(view.state, view.dispatch, view)).toBe(true);
  await settle();
  expect(view.state.doc.textContent).toBe("Hello");
  // Emptied again, and the edit before it is still in the stack.
  view.dispatch(view.state.tr.insertText("!", 6));
  await settle();
  view.dispatch(StateEffect.add(view.state.tr, network.reconfigure(union())));
  await settle();
  undo(view.state, view.dispatch, view);
  await settle();
  expect(view.state.doc.textContent).toBe("Hello");
});
