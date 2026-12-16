import { defineBasicExtension } from "@editor-components/basic";
import { deleteBackward, deleteForward, enter, indent, outdent, undo } from "@editor-components/core";
import { moveBlockDown, moveBlockUp } from "@editor-components/extensions/block-actions";
import { isFolded, toggleFoldAt } from "@editor-components/extensions/toggle-list";
import { setup } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { closeHistory, undoDepth } from "prosemirror-history";
import { type Command, type EditorState, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { type Action, fuzz, numbers, pick, random } from "./kit";
import { checkValid, difference } from "./page";

// A folded toggle reads as its summary, whatever is done around it: a toggle list's item, a flat
// list's toggle and a toggle heading, in nested and flat lists. After any edit next to, inside or
// around one, the editor holds these:
//
// - the cursor is never in a folded body, so what is typed next is never hidden;
// - a folded body the edit didn't select keeps its blocks, folded under a summary: Enter, Backspace,
//   Delete, Tab, Shift-Tab, a move or a paste beside it never joins a hidden line or drops the fold,
//   and Backspace or Delete at a toggle's edge never joins it with the toggle after it;
// - no toggle folds that wasn't folded (deleting a folded toggle doesn't fold the one after it);
// - undo gives back the document as it was before the edit.

type Lists = "nested" | "flat";

/** Whether `node` folds: a toggle list's item, a flat list's toggle, or a toggle heading. */
const isToggle = (node: Node, parent: Node | null) =>
  node.type.name === "toggle_heading" ||
  (node.type.name === "list_item" && parent?.type.name === "toggle_list") ||
  (node.type.name === "list" && node.attrs.kind === "toggle");

function togglesOf(doc: Node): number[] {
  const found: number[] = [];
  doc.descendants((node, pos, parent) => void (isToggle(node, parent) && found.push(pos)));
  return found;
}

/** The blocks under each folded toggle's summary. */
function foldedBodies(state: EditorState): { pos: number; from: number; to: number; body: Node[] }[] {
  return togglesOf(state.doc)
    .filter((pos) => isFolded(state, pos))
    .map((pos) => {
      const node = state.doc.nodeAt(pos)!;
      const body: Node[] = [];
      node.forEach((child, _, i) => void (i > 0 && body.push(child)));
      return { pos, from: pos + 1 + node.child(0).nodeSize, to: pos + node.nodeSize - 1, body };
    });
}

/** Whether `pos` is somewhere a fold hides: below the summary of a folded toggle. */
function hidden(state: EditorState, pos: number) {
  const $pos = state.doc.resolve(pos);
  for (let d = $pos.depth; d > 0; d--) if ($pos.index(d) > 0 && isToggle($pos.node(d), $pos.node(d - 1)) && isFolded(state, $pos.before(d))) return true;
  return false;
}

/**
 * Whether the cursor is in a toggle's summary that is blocks rather than a line: a flat toggle whose
 * first child is a list or a toggle heading, which a paste or a join can make. The fold takes the
 * first child as the summary, and an edit at its last line can still reach into the hidden body, so
 * the invariants leave this shape out (a known gap, not one of these properties).
 */
function inBlockSummary(state: EditorState): boolean {
  const { $head } = state.selection;
  for (let d = $head.depth - 1; d > 0; d--)
    if ($head.index(d) === 0 && isToggle($head.node(d), $head.node(d - 1)) && !$head.node(d).child(0).isTextblock) return true;
  return false;
}

/** Textblock positions the cursor can be put at: every one not hidden by a fold. */
function visibleText(state: EditorState): number[] {
  const out: number[] = [];
  state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (!hidden(state, pos + 1)) for (let i = 0; i <= node.content.size; i++) out.push(pos + 1 + i);
    return false;
  });
  return out;
}

const TEXTS = ["a", "bc", "def"];

/** A random page of paragraphs, bullets and toggles, toggles nested in bodies and in bullets. */
function pageOf(lists: Lists, next: () => number): string {
  let n = 0;
  const p = () => `<p>${pick(TEXTS, next())}${n++}</p>`;
  const toggle = (depth: number): string => {
    const body = Array.from({ length: Math.floor(next() * 3) }, () => block(depth + 1)).join("");
    const r = next();
    // A summary that is a divider, as a pasted toggle can start: folding selects it.
    const summary = lists === "flat" && r < 0.1 ? "<hr>" : p();
    if (r < 0.35) return `<div data-node="toggle_heading"><h2>T${n++}</h2>${body}</div>`;
    return lists === "flat" ? `<ul><li data-list-kind="toggle">${summary}${body}</li></ul>` : `<ul data-node="toggle_list"><li>${summary}${body}</li></ul>`;
  };
  const block = (depth: number): string => {
    const r = next();
    if (depth > 2 || r < 0.4) return p();
    if (r < 0.55) return `<ul><li>${p()}${depth < 2 && next() < 0.5 ? toggle(depth + 1) : ""}</li></ul>`;
    return toggle(depth);
  };
  return Array.from({ length: 2 + Math.floor(next() * 4) }, () => block(0)).join("") || p();
}

const COMMANDS: [string, Command][] = [
  ["Enter", enter],
  ["Backspace", deleteBackward],
  ["Delete", deleteForward],
  ["Tab", indent],
  ["Shift-Tab", outdent],
  ["move up", moveBlockUp],
  ["move down", moveBlockDown],
];

/** Actions: `edit` (a cursor or range, then a key's command), `paste` (a copied range at a cursor), `fold`, `undo`. */
function generate(seed: number): Action[] {
  const next = random(seed);
  const actions: Action[] = [{ kind: "page", at: [seed] }];
  for (let i = 0; i < 24; i++) {
    const r = next();
    const kind = r < 0.6 ? "edit" : r < 0.7 ? "paste" : r < 0.85 ? "fold" : "undo";
    actions.push({ kind, at: numbers(next, 4) });
  }
  return actions;
}

/** Each place `blocks` sit side by side in `doc`, in order: their parent's position (-1 for the document) and the first one's index. */
function placesOf(doc: Node, blocks: readonly Node[]): { pos: number; index: number }[] {
  const found: { pos: number; index: number }[] = [];
  const look = (parent: Node, pos: number) => {
    for (let i = 0; i + blocks.length <= parent.childCount; i++) if (blocks.every((block, j) => parent.child(i + j).eq(block))) found.push({ pos, index: i });
  };
  look(doc, -1);
  doc.descendants((node, pos) => {
    if (node.isTextblock) return false;
    look(node, pos);
    return true;
  });
  return found;
}

/**
 * What became of the folded bodies of `placed` an edit didn't reach (`reached`): each is still in
 * the document, folded where its toggle is still a toggle, unless the edit took the cursor into it,
 * which unfolds it (Tab on the line after it). An edit outside the toggle leaves it a toggle; one
 * in its summary may make it another block (Backspace at a toggle heading's start). Throws otherwise.
 */
function checkBodies(placed: EditorState, after: EditorState, reached: (from: number, to: number) => boolean) {
  const { head } = after.selection;
  const { from: start, to: end } = placed.selection;
  for (const { pos, from, to, body } of foldedBodies(placed)) {
    if (!body.length || reached(from, to)) continue;
    const was = placed.doc.nodeAt(pos)!;
    const places = placesOf(after.doc, body);
    const where = `the folded toggle at ${pos}:\n${placed.doc}\n---- now:\n${after.doc}`;
    if (!places.length) throw new Error(`an edit beside it changed the hidden body of ${where}`);
    const inside = start > pos && end < to + 1;
    const kept = places.some(({ pos, index }) => {
      if (index !== 1 || pos < 0) return inside;
      const toggle = after.doc.nodeAt(pos)!;
      // Under another kind of toggle, it isn't the toggle that was folded (Backspace at a toggle heading's start lifts its heading out).
      if (!isToggle(toggle, after.doc.resolve(pos).parent) || toggle.type !== was.type || toggle.child(0).type !== was.child(0).type) return inside;
      return isFolded(after, pos) || (head > pos + 1 + toggle.child(0).nodeSize && head < pos + toggle.nodeSize);
    });
    if (!kept) throw new Error(`an edit beside it unfolded ${where}`);
  }
}

/**
 * Throws if a toggle folded that wasn't folded before, known by its body or, for one that had none,
 * its summary: a deleted folded toggle's fold doesn't pass to the next.
 */
function checkNoNewFolds(placed: EditorState, after: EditorState) {
  const summary = (state: EditorState, pos: number) => state.doc.nodeAt(pos)!.child(0);
  const before = foldedBodies(placed).map(({ pos, body }) => ({ summary: summary(placed, pos), body }));
  for (const { pos, body } of foldedBodies(after)) {
    if (!body.length) continue;
    const at = before.findIndex((old) => (old.body.length ? old.body.every((node, i) => body[i]?.eq(node)) : old.summary.eq(summary(after, pos))));
    if (at < 0) throw new Error(`the toggle at ${pos} folded, which wasn't folded:\n${placed.doc}\n---- now:\n${after.doc}`);
    before.splice(at, 1);
  }
}

function execute(lists: Lists) {
  return (actions: Action[]) => {
    const [first, ...rest] = actions;
    // The page is the run's first action, so a shrunk run keeps it.
    if (first?.kind !== "page") return;
    const next = random(first.at[0] ?? 1);
    const ed = setup(defineBasicExtension({ lists }), pageOf(lists, next));
    const { view } = ed;
    // Fold every other toggle to start with.
    for (const [i, pos] of togglesOf(view.state.doc).entries()) if (i % 2 === 0) toggleFoldAt(pos)(view.state, view.dispatch, view);
    const undone: Node[] = [];
    // Set where an edit's cursor was in a summary made of blocks; see `inBlockSummary`.
    let blockSummary = false;
    try {
      for (const action of rest) {
        const [a = 0, b = 0, c = 0, d = 0] = action.at;
        const state = view.state;
        const visible = visibleText(state);
        blockSummary = false;
        // Each edit is its own undo step.
        view.updateState(view.state.apply(closeHistory(view.state.tr)));
        if (action.kind === "undo") {
          const expected = undone.pop();
          undo(view.state, view.dispatch, view);
          if (expected && !view.state.doc.eq(expected)) throw new Error(`undo didn't give back the document: ${difference(expected, view.state.doc)}`);
        } else if (action.kind === "fold") {
          // Only a toggle in sight, its arrow being what folds it, and one whose summary is a line (see `inBlockSummary`).
          const line = (pos: number) => {
            const summary = state.doc.nodeAt(pos)!.child(0);
            return summary.isTextblock || summary.isLeaf;
          };
          const pos = pick(
            togglesOf(state.doc).filter((pos) => !hidden(state, pos + 1) && line(pos)),
            a,
          );
          if (pos !== undefined) toggleFoldAt(pos)(state, view.dispatch, view);
        } else if (visible.length) {
          const anchor = pick(visible, a)!;
          const head = c < 0.75 ? anchor : pick(visible, d)!;
          view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, anchor, head)));
          const placed = view.state;
          blockSummary = inBlockSummary(placed);
          const [name, command] = pick(COMMANDS, b)!;
          if (action.kind === "edit") command(placed, view.dispatch, view);
          else {
            const from = pick(visible, d)!;
            const slice = placed.doc.slice(Math.min(from, anchor), Math.max(from, anchor));
            if (slice.content.size) {
              const { dom, text } = view.serializeForClipboard(slice);
              const clipboardData = { getData: (type: string) => (type === "text/html" ? dom.innerHTML : type === "text/plain" ? text : "") };
              view.pasteHTML(dom.innerHTML, Object.assign(new Event("paste"), { clipboardData }) as unknown as ClipboardEvent);
            }
          }
          // Enter over text selected in one line is Enter at the caret the text's deletion leaves, when
          // text is left (Enter on a line left empty leaves its list, which Enter over all of it doesn't).
          const { $from, $to, empty } = placed.selection;
          const left = $from.parentOffset > 0 || $to.parentOffset < $to.parent.content.size;
          if (action.kind === "edit" && name === "Enter" && !empty && $from.sameParent($to) && left) {
            let caret = placed.apply(placed.tr.deleteSelection());
            enter(caret, (tr) => (caret = caret.apply(tr)));
            const folds = (state: EditorState) => foldedBodies(state).map(({ pos }) => pos);
            if (!caret.doc.eq(view.state.doc) || `${folds(caret)}` !== `${folds(view.state)}`)
              throw new Error(
                `Enter over a selection isn't Enter at the caret its deletion leaves:\n${placed.doc}\n---- over it:\n${view.state.doc}\n---- at the caret:\n${caret.doc}`,
              );
          }
          // An undo step to check: what the history recorded, a step that changed nothing included.
          if (undoDepth(view.state) > undoDepth(placed)) undone.push(placed.doc);
          // A folded toggle a range reached is the range's to change; one a cursor is beside keeps its hidden body.
          // A paste into a summary, or a cursor in a summary that is itself blocks (a toggle heading
          // turned into a flat toggle's first line), splits what holds the body, as a range does.
          const reached = (from: number, to: number) => {
            const { from: start, to: end, empty } = placed.selection;
            const toggle = placed.doc.resolve(from).before();
            if (!empty) return start <= to + 1 && end >= toggle;
            const inSummary = start > toggle && start < from;
            return (start >= from && start <= to) || (inSummary && (action.kind === "paste" || blockSummary));
          };
          checkBodies(placed, view.state, reached);
          // A range joins blocks into a folded toggle's summary, which may give it a body; that fold is the range's.
          if (placed.selection.empty) checkNoNewFolds(placed, view.state);
          // What a paste does to the history (an appended upload, a link's preview) isn't one step to check.
          if (action.kind === "paste") undone.length = 0;
        }
        checkValid(view.state);
        if (!blockSummary && hidden(view.state, view.state.selection.head))
          throw new Error(
            `${action.kind}: the cursor is in a folded body:\n${state.doc} at ${state.selection.head}\n---- now:\n${view.state.doc} at ${view.state.selection.head}`,
          );
      }
    } finally {
      ed.destroy();
    }
  };
}

for (const lists of ["nested", "flat"] as const)
  fuzz(`${lists} lists: folded toggles stay folded around any edit, hide no cursor, fold nothing new, and undo gives the document back`, {
    runs: 150,
    generate,
    execute: execute(lists),
  });

// One named example of each kind the fuzzer covers, to read as documentation, and one it can't:
// a folded toggle deleted outright, as a command's own transaction does, never passing its fold on.
test("deleting a folded toggle doesn't fold the toggle that moves into its place", () => {
  const ed = setup(defineBasicExtension(), `<ul data-node="toggle_list"><li><p>A</p><p>a body</p></li><li><p>B</p><p>b body</p></li></ul>`);
  expect(ed.run(toggleFoldAt(1))).toBe(true);
  const { state } = ed.view;
  ed.view.dispatch(state.tr.delete(1, 1 + state.doc.child(0).child(0).nodeSize));
  expect(ed.view.state.doc.child(0).child(0).firstChild?.textContent).toBe("B");
  expect(isFolded(ed.view.state, 1)).toBe(false);
  ed.destroy();
});

test("Enter in the middle of a folded summary starts the next toggle with its tail, the body still folded under the first half", () => {
  const ed = setup(defineBasicExtension(), `<ul data-node="toggle_list"><li><p>AB</p><p>body</p></li></ul>`);
  expect(ed.run(toggleFoldAt(1))).toBe(true);
  ed.select(4);
  ed.run(enter);
  expect(ed.doc()).toBe('doc(toggle_list(list_item(paragraph("A"), paragraph("body")), list_item(paragraph("B"))))');
  expect(isFolded(ed.view.state, 1)).toBe(true);
  ed.destroy();
});

test("Tab on a folded flat toggle takes its body with it", () => {
  const ed = setup(defineBasicExtension({ lists: "flat" }), `<ul><li><p>x</p></li></ul><ul data-node="toggle_list"><li><p>A</p><p>a body</p></li></ul>`);
  expect(ed.run(toggleFoldAt(5))).toBe(true);
  ed.select(7);
  ed.run(indent);
  expect(ed.doc()).toBe('doc(list(paragraph("x"), list(paragraph("A"), paragraph("a body"))))');
  ed.destroy();
});
