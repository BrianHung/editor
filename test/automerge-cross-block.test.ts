// @vitest-environment jsdom
import * as A from "@automerge/automerge";
import { basicSchemaAdapter, pmDocFromSpans, pmNodeToSpans, syncPlugin } from "@automerge/prosemirror";
import type { Node } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";

// A deletion across a block boundary, made by one peer and received by another through
// @automerge/prosemirror 0.2.0's own syncPlugin: the receiver's editor should show what its replica
// holds. It doesn't (upstream-drafts/automerge-prosemirror-cross-block.md), which is why the
// collaboration fuzz keeps Automerge peers' edits within one block. Each case fails until upstream
// fixes it; then drop `.fails` and let the fuzz edit across blocks.

type Text = { text: string };
const { schema } = basicSchemaAdapter;
const path = ["text"];

/** A peer on its own copy of `start`: a minimal DocHandle, and an editor synced through it. */
function peer(start: A.Doc<Text>) {
  let doc = A.clone(start);
  const listeners = new Set<(payload: unknown) => void>();
  const apply = (next: A.Doc<Text>, patches: A.Patch[], patchInfo: unknown) => {
    doc = next;
    if (patches.length) for (const listener of listeners) listener({ handle, doc, patches, patchInfo });
  };
  const handle = {
    doc: () => doc,
    change(fn: A.ChangeFn<Text>) {
      let patches: A.Patch[] = [];
      let info: unknown;
      const next = A.change(doc, { patchCallback: (p, i) => ((patches = p), (info = i)) }, fn);
      apply(next, patches, info);
    },
    on: (_: string, listener: (payload: unknown) => void) => listeners.add(listener),
    off: (_: string, listener: (payload: unknown) => void) => listeners.delete(listener),
    receive(changes: Uint8Array[]) {
      let patches: A.Patch[] = [];
      let info: unknown;
      const [next] = A.applyChanges(doc, changes, { patchCallback: (p, i) => ((patches = p), (info = i)) });
      apply(next, patches, info);
    },
  };
  const state = EditorState.create({
    schema,
    doc: pmDocFromSpans(basicSchemaAdapter, A.spans(doc, path)),
    // biome-ignore lint/suspicious/noExplicitAny: the minimal handle stands in for automerge-repo's DocHandle
    plugins: [syncPlugin({ adapter: basicSchemaAdapter, handle: handle as any, path })],
  });
  return { handle, view: new EditorView(document.createElement("div"), { state }) };
}

const p = (text: string) => schema.node("paragraph", null, text ? [schema.text(text)] : []);
const ul = (text: string) => schema.node("bullet_list", null, [schema.node("list_item", null, [p(text)])]);

test.fails.each([
  ["from a list item into the paragraph after it", [ul("ab"), p("cd")], 4, 9],
  ["from a paragraph into the paragraph after it", [p("ab"), p("cd")], 2, 6],
  ["from mid-paragraph into a list item", [p("ab"), ul("cde")], 2, 9],
  ["from a paragraph's start into a list item", [p("ab"), ul("cde")], 1, 9],
] as [string, Node[], number, number][])("a deletion %s shows on the other peer as its replica holds it", (_, blocks, from, to) => {
  const start = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, schema.node("doc", null, blocks))));
  const [a, b] = [peer(start), peer(start)];
  const before = a.handle.doc();
  a.view.dispatch(a.view.state.tr.setSelection(TextSelection.create(a.view.state.doc, from, to)).deleteSelection());
  b.handle.receive(A.getChanges(before, a.handle.doc()));
  const held = pmDocFromSpans(basicSchemaAdapter, A.spans(b.handle.doc(), path));
  expect(b.view.state.doc.toString()).toBe(held.toString());
  expect(held.toString()).toBe(a.view.state.doc.toString());
});
