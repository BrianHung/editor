import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans } from "@automerge/prosemirror";
import { BlockSelection } from "@editor-components/block-selection";
import { automergeSync } from "@editor-components/collaboration/automerge";
import { createState, markSpecs, mode, nodeSpecs, redo, StateEffect, undo, union } from "@editor-components/core";
import { correctTransaction, dispatchTransaction, remoteEffect, settle } from "@editor-components/core/binding";
import { focusMode } from "@editor-components/extensions/focus-mode";
import { history } from "@editor-components/extensions/history";
import { setup } from "@editor-components/test-utils";
import { redoDepth, undoDepth } from "prosemirror-history";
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
  // Bold over the struck text changes nothing; over "it", it is a format suggestion, an undo event of its own.
  (state) => state.tr.addMark(textStart(state), textStart(state) + 4, state.schema.marks.strong!.create()),
  (state) => history.isolate(state.tr.addMark(textStart(state) + 5, textStart(state) + 7, state.schema.marks.strong!.create())),
  commandStep((state, dispatch) => undo(state, dispatch)),
];

/** What a side ends in: its document, selection, plugins and history. */
const ending = (state: EditorState) => ({
  doc: state.doc.toString(),
  selection: state.selection.toJSON(),
  plugins: state.plugins.length,
  undo: undoDepth(state),
  redo: redoDepth(state),
});

test("transactions applied to a bare state end as a view's do", () => {
  // after each step, in each mode, and after an undo and a redo of it, a bare state and a view agree on document, selection, plugins and history; applied uncorrected, a step ends there too or changes nothing
  const content = "<h1>Plan</h1><p>Ship it</p>";
  let bare = createState(pageExtension, { content });
  const editor = setup(pageExtension, content);
  const both = (step: Step, label: string) => {
    const a = step(bare);
    const b = step(editor.view.state);
    expect(!!a, label).toBe(!!b);
    if (!a || !b) return false;
    const corrected = settle(bare.apply(correctTransaction(bare, a)));
    // The mode's guard refuses an edit its mode records otherwise, rather than apply it as something else.
    const raw = settle(bare.apply(a));
    expect([corrected.doc.toString(), bare.doc.toString()], label).toContain(raw.doc.toString());
    bare = corrected;
    editor.view.dispatch(b);
    expect(ending(bare), label).toEqual(ending(editor.view.state));
    return true;
  };
  try {
    for (const [i, step] of STEPS.entries()) {
      both(step, `step ${i}`);
      const after = bare.doc.toString();
      // A redo right after an undo ends where the undo began.
      if (both(commandStep(undo), `undo after step ${i}`) && both(commandStep(redo), `redo after step ${i}`))
        expect(bare.doc.toString(), `redo after step ${i}`).toBe(after);
    }
    // The peer's "!" stays: undo took back only this editor's own typing.
    expect(bare.doc.textContent).toContain("Ship it!");
    expect(bare.doc.textContent).not.toContain("soon");
    expect(bare.doc.toString()).toContain('insertion(" maybe")');
    expect(bare.doc.toString()).toContain('deletion("Ship ")');
    expect(bare.doc.toString()).not.toContain("strong");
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
    const probes: [string, (side: typeof bare) => void][] = [
      ["undo", ({ view }) => undo(view.state, view.dispatch, view)],
      ["redo", ({ view }) => redo(view.state, view.dispatch, view)],
    ];
    for (const [i, step] of steps.entries()) {
      step(bare);
      step(live);
      expect(ending(bare.view.state), `step ${i}`).toEqual(ending(live.view.state));
      if (i === steps.length - 1) break;
      // An undo and a redo after each step, which end where they began.
      const after = bare.view.state.doc.toString();
      for (const [name, probe] of probes) {
        probe(bare);
        probe(live);
        expect(ending(bare.view.state), `${name} after step ${i}`).toEqual(ending(live.view.state));
      }
      expect(bare.view.state.doc.toString(), `redo after step ${i}`).toBe(after);
    }
    // The peer's text stays: undo took back only this editor's own typing.
    expect(bare.view.state.doc.textContent).toBe("Oh, Hello");
  } finally {
    bare.view.destroy();
    live.view.destroy();
  }
});
