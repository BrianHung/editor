import { defineDispatchFilter, onEffect, setMode, undo, union } from "@editor-components/core";
import { blocksMovedOut, moveBlocksOut, selectBlockAt } from "@editor-components/extensions/block-actions";
import { acceptAllChanges, proposeEdit, rejectAllChanges } from "@editor-components/review";
import { setup } from "@editor-components/test-utils";
import type { Fragment, Node } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { expect, test } from "vitest";
import { pageExtension, START } from "./fuzz/page";

/** Each non-empty textblock's text: what a move must neither lose nor copy. */
function texts(content: Node | Fragment, into: string[] = []): string[] {
  content.descendants((node) => {
    if (node.isTextblock && node.textContent) into.push(node.textContent);
    return !node.isTextblock;
  });
  return into;
}

/** A page whose host keeps what Move to hands it, and can refuse the editor's dispatches. */
function page() {
  const moved: Fragment[] = [];
  const refusing = { now: false };
  const editor = setup(
    union(
      pageExtension,
      onEffect(blocksMovedOut, ({ content }) => moved.push(content.content)),
      defineDispatchFilter((tr) => (refusing.now ? null : tr)),
    ),
    START,
  );
  /** The page's text and the host's together: always the start's. */
  const everywhere = () =>
    texts(
      editor.view.state.doc,
      moved.flatMap((fragment) => texts(fragment)),
    ).sort();
  return { editor, moved, refusing, everywhere };
}

/** Where each block of the start page is that a handle can select, the title aside. */
const blocks = (() => {
  const { editor } = page();
  const found: number[] = [];
  editor.view.state.doc.descendants((node, pos) => {
    if (node.isBlock && selectBlockAt(pos)(editor.view.state)) found.push(pos);
  });
  return found;
})();

/** Ways to move a selected block out, and what may come after. */
const scenarios: [string, (run: (command: Command) => boolean) => void][] = [
  ["edit, then undo", (run) => run(moveBlocksOut("elsewhere")) && run(undo)],
  ["suggest, then accept", (run) => (run(setMode("suggest")), run(moveBlocksOut("elsewhere")), run(setMode("edit")), run(acceptAllChanges))],
  ["suggest, then reject", (run) => (run(setMode("suggest")), run(moveBlocksOut("elsewhere")), run(setMode("edit")), run(rejectAllChanges))],
  ["proposed, then accept", (run) => (run(proposeEdit(moveBlocksOut("elsewhere"))), run(acceptAllChanges))],
  ["proposed, then reject", (run) => (run(proposeEdit(moveBlocksOut("elsewhere"))), run(rejectAllChanges))],
];

// Move to handed the block over before its dispatch was known: a refused dispatch, or a suggested
// deletion that was rejected or undone, left it in both places.
test.each(scenarios)("moving any block out keeps every line in exactly one place: %s", (_, then) => {
  const start = page().everywhere();
  for (const at of blocks) {
    const { editor, everywhere } = page();
    editor.run(selectBlockAt(at));
    then(editor.run);
    expect(everywhere(), `the block at ${at}`).toEqual(start);
  }
});

test("a dispatch the editor refuses moves nothing", () => {
  for (const at of blocks) {
    const { editor, moved, refusing } = page();
    editor.run(selectBlockAt(at));
    const before = editor.view.state.doc;
    refusing.now = true;
    editor.run(moveBlocksOut("elsewhere"));
    expect(moved).toEqual([]);
    expect(editor.view.state.doc.eq(before)).toBe(true);
  }
});

test("a move hands the host the blocks it deleted, once", () => {
  for (const at of blocks) {
    const { editor, moved } = page();
    editor.run(selectBlockAt(at));
    const before = page().everywhere();
    expect(editor.run(moveBlocksOut("elsewhere"))).toBe(true);
    expect(moved).toHaveLength(1);
    expect([...texts(editor.view.state.doc), ...texts(moved[0] as Fragment)].sort()).toEqual(before);
  }
});
