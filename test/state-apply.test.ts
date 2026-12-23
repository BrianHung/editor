import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans } from "@automerge/prosemirror";
import { BlockSelection } from "@editor-components/block-selection";
import { automergeSync } from "@editor-components/collaboration/automerge";
import { createState, markSpecs, mode, nodeSpecs, StateEffect, undo, union } from "@editor-components/core";
import { dispatchTransaction, remoteEffect, settle } from "@editor-components/core/binding";
import { focusMode } from "@editor-components/extensions/focus-mode";
import { history } from "@editor-components/extensions/history";
import { setup } from "@editor-components/test-utils";
import type { EditorState, Transaction } from "prosemirror-state";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { extras, pageExtension } from "./fuzz/page";

/** A step of the run: the transaction it makes from the state it is given, the same on either side. */
type Step = (state: EditorState) => Transaction | null;

const textStart = (state: EditorState) => {
  let start = 0;
  state.doc.descendants((node, pos) => void (node.isTextblock && node.textContent.startsWith("Ship it") && (start = pos + 1)));
  return start;
};

const textEnd = (state: EditorState) => {
  let end = 0;
  state.doc.descendants((node, pos) => void (node.isTextblock && node.textContent.startsWith("Ship it") && (end = pos + 1 + node.content.size)));
  return end;
};

const commandStep =
  (command: (state: EditorState, dispatch: (tr: Transaction) => void) => boolean): Step =>
  (state) => {
    let made: Transaction | null = null;
    command(state, (tr) => void (made = tr));
    return made;
  };

const STEPS: Step[] = [
  (state) => state.tr.setSelection(TextSelection.create(state.doc, textEnd(state))),
  (state) => state.tr.insertText(" soon"),
  // Another peer's change: never this history's to undo.
  (state) => StateEffect.add(state.tr.insertText("!", textEnd(state)), remoteEffect.of(true)),
  (state) => state.tr.setSelection(BlockSelection.create(state.doc, state.doc.resolve(textEnd(state)).before())),
  (state) => state.tr.setSelection(TextSelection.create(state.doc, textEnd(state))),
  (state) => StateEffect.add(state.tr, extras.reconfigure(focusMode())),
  commandStep(mode.set("comment")),
  commandStep(mode.set("edit")),
  commandStep((state, dispatch) => undo(state, dispatch)),
  // The suggest mode records each edit as suggestions: an insertion, and a deletion kept struck.
  commandStep(mode.set("suggest")),
  (state) => state.tr.insertText(" maybe", textEnd(state)),
  (state) => state.tr.delete(textStart(state), textStart(state) + "Ship ".length),
];

test("transactions applied to a bare state end as a view's do", () => {
  // the same transactions, applied with state.apply and dispatched to a view, end in the same document, selection, plugins and history
  const content = "<h1>Plan</h1><p>Ship it</p>";
  let bare = createState(pageExtension, { content });
  const editor = setup(pageExtension, content);
  try {
    for (const [i, step] of STEPS.entries()) {
      const a = step(bare);
      const b = step(editor.view.state);
      expect(!!a, `step ${i}`).toBe(!!b);
      if (!a || !b) continue;
      bare = settle(bare.apply(a));
      editor.view.dispatch(b);
      const live = editor.view.state;
      expect(bare.doc.toString(), `step ${i}`).toBe(live.doc.toString());
      expect(bare.selection.toJSON(), `step ${i}`).toEqual(live.selection.toJSON());
      expect(bare.plugins.length, `step ${i}`).toBe(live.plugins.length);
    }
    // The peer's "!" stays: undo took back only this editor's own typing.
    expect(bare.doc.textContent).toContain("Ship it!");
    expect(bare.doc.textContent).not.toContain("soon");
    expect(bare.doc.toString()).toContain('insertion(" maybe")');
    expect(bare.doc.toString()).toContain('deletion("Ship ")');
  } finally {
    editor.destroy();
  }
});

/** A replica's handle as @automerge/prosemirror's `syncPlugin` edits through it, and another peer's edit merged into it. */
function replica(doc: A.Doc<{ text: string }>) {
  const listeners = new Set<Parameters<DocHandle<A.Doc<{ text: string }>>["on"]>[1]>();
  const handle: DocHandle<A.Doc<{ text: string }>> = {
    doc: () => doc,
    change: (fn) => {
      const before = doc;
      let patches: A.Patch[] = [];
      doc = A.change(doc, { patchCallback: (p) => void (patches = p) }, fn);
      for (const listener of listeners) listener({ handle, doc, patches, patchInfo: { before, after: doc, source: "change" } });
    },
    on: (_, listener) => void listeners.add(listener),
    off: (_, listener) => void listeners.delete(listener),
  };
  return { handle, peer: (fn: (d: { text: string }) => void) => handle.change(fn) };
}

test("an Automerge peer's change ends a bare state as a view's", () => {
  // a view whose dispatch is state.apply alone and one with core's dispatch take the same local edits, peer's change and undo to the same document
  const path = ["text"];
  const { schema } = basicSchemaAdapter;
  const seed = A.change(A.from({ text: "" }), (d) =>
    A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Hello")])]))),
  );
  const applyOnly = function (this: EditorView, tr: Transaction) {
    this.updateState(settle(this.state.apply(tr)));
  };
  const [bare, live] = [applyOnly, dispatchTransaction].map((dispatch) => {
    const { handle, peer } = replica(A.clone(seed));
    const extension = union(
      nodeSpecs.of(schema.spec.nodes.toObject()),
      markSpecs.of(schema.spec.marks.toObject()),
      history(),
      automergeSync({ handle, path, adapter: basicSchemaAdapter }),
    );
    const content = pmDocFromSpans(basicSchemaAdapter, A.spans(handle.doc(), path)).toJSON();
    return { view: new EditorView(document.createElement("div"), { state: createState(extension, { content }), dispatchTransaction: dispatch }), peer };
  }) as [{ view: EditorView; peer: (fn: (d: { text: string }) => void) => void }, { view: EditorView; peer: (fn: (d: { text: string }) => void) => void }];
  try {
    const steps: ((side: typeof bare) => void)[] = [
      ({ view }) => view.dispatch(view.state.tr.insertText(" world", view.state.doc.content.size - 1)),
      ({ peer }) => peer((d) => A.splice(d, path, 0, 0, "Oh, ")),
      ({ view }) => undo(view.state, view.dispatch, view),
    ];
    for (const [i, step] of steps.entries()) {
      step(bare);
      step(live);
      expect(bare.view.state.doc.toString(), `step ${i}`).toBe(live.view.state.doc.toString());
    }
    // The peer's text stays: undo took back only this editor's own typing.
    expect(bare.view.state.doc.textContent).toBe("Oh, Hello");
  } finally {
    bare.view.destroy();
    live.view.destroy();
  }
});
