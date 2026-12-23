import { BlockSelection } from "@editor-components/block-selection";
import { createState, mode, StateEffect, undo } from "@editor-components/core";
import { remoteEffect, settle } from "@editor-components/core/binding";
import { focusMode } from "@editor-components/extensions/focus-mode";
import { setup } from "@editor-components/test-utils";
import type { EditorState, Transaction } from "prosemirror-state";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { extras, pageExtension } from "./fuzz/page";

/** A step of the run: the transaction it makes from the state it is given, the same on either side. */
type Step = (state: EditorState) => Transaction | null;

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
  } finally {
    editor.destroy();
  }
});
