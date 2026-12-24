import { type Command, createState, effectListener, plugin, undo, union, mode } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { blockActions } from "@editor-components/extensions/block-actions";
import { suggestions, review } from "@editor-components/review";
import type { Fragment, Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";

import { afterEach, expect, test } from "vitest";
import { pageExtension, START } from "./fuzz/page";

/** Each non-empty textblock's text: what a move must neither lose nor copy. */
function texts(content: Node | Fragment, into: string[] = []): string[] {
  content.descendants((node) => {
    if (node.isTextblock && node.textContent) into.push(node.textContent);
    return !node.isTextblock;
  });
  return into;
}

/** The page on screen: what Move to has handed its host, and whether the host refuses dispatches. */
const host = { moved: [] as Fragment[], refusing: false };

// Every page starts from this one state, a value, made once: making it is most of a page's cost,
// and these tests mount a page for each of the start's 42 blocks.
const startState = createState(
  union(
    pageExtension,
    effectListener(blockActions.movedOut, ({ content }) => host.moved.push(content.content)),
    plugin.of(new Plugin({ filterTransaction: () => !host.refusing })),
  ),
  { content: START },
);

let mounted: (() => void) | undefined;
const unmount = () => {
  mounted?.();
  mounted = undefined;
};
afterEach(unmount);

// Each test mounts a page per block, and jsdom makes drawing the look's classes most of that: a
// test's budget is the mounts', not one edit's.
const mounts = { timeout: 30_000 };

/** A page whose host keeps what Move to hands it, and can refuse the editor's dispatches. One is on screen at a time. */
function page() {
  unmount();
  host.moved = [];
  host.refusing = false;
  const place = document.body.appendChild(document.createElement("div"));
  const view = new EditorView(place, { state: startState, dispatchTransaction });
  mounted = () => {
    view.destroy();
    place.remove();
  };
  const editor = { view, run: (command: Command) => command(view.state, view.dispatch, view) };
  /** The page's text and the host's together: always the start's. */
  const everywhere = () =>
    texts(
      view.state.doc,
      host.moved.flatMap((fragment) => texts(fragment)),
    ).sort();
  return { editor, moved: host.moved, everywhere };
}

/** The start page's text, which every page and its host must keep between them. */
const start = texts(startState.doc).sort();

/** Where each block of the start page is that a handle can select, the title aside. */
const blocks: number[] = [];
startState.doc.descendants((node, pos) => {
  if (node.isBlock && blockActions.selectAt(pos)(startState)) blocks.push(pos);
});

/** Ways to move a selected block out, and what may come after. */
const scenarios: [string, (run: (command: Command) => boolean) => void][] = [
  ["edit, then undo", (run) => run(blockActions.moveOut("elsewhere")) && run(undo)],
  ["suggest, then accept", (run) => (run(mode.set("suggest")), run(blockActions.moveOut("elsewhere")), run(mode.set("edit")), run(review.acceptAll))],
  ["suggest, then reject", (run) => (run(mode.set("suggest")), run(blockActions.moveOut("elsewhere")), run(mode.set("edit")), run(review.rejectAll))],
  ["proposed, then accept", (run) => (run(suggestions.propose(blockActions.moveOut("elsewhere"))), run(review.acceptAll))],
  ["proposed, then reject", (run) => (run(suggestions.propose(blockActions.moveOut("elsewhere"))), run(review.rejectAll))],
];

// Move to handed the block over before its dispatch was known: a refused dispatch, or a suggested
// deletion that was rejected or undone, left it in both places.
test.each(scenarios)("moving blocks out keeps every line once: %s", mounts, (_, then) => {
  for (const at of blocks) {
    const { editor, everywhere } = page();
    editor.run(blockActions.selectAt(at));
    then(editor.run);
    expect(everywhere(), `the block at ${at}`).toEqual(start);
  }
});

test("a dispatch the editor refuses moves nothing", mounts, () => {
  for (const at of blocks) {
    const { editor, moved } = page();
    editor.run(blockActions.selectAt(at));
    const before = editor.view.state.doc;
    host.refusing = true;
    editor.run(blockActions.moveOut("elsewhere"));
    expect(moved).toEqual([]);
    expect(editor.view.state.doc.eq(before)).toBe(true);
  }
});

test("a move hands the host the blocks it deleted, once", mounts, () => {
  for (const at of blocks) {
    const { editor, moved } = page();
    editor.run(blockActions.selectAt(at));
    expect(editor.run(blockActions.moveOut("elsewhere"))).toBe(true);
    expect(moved).toHaveLength(1);
    expect([...texts(editor.view.state.doc), ...texts(moved[0] as Fragment)].sort()).toEqual(start);
  }
});
