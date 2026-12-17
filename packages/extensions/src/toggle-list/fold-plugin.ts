import {
  ariaKeyShortcuts,
  definePlugin,
  deleteBackward,
  deleteForward,
  effectValues,
  enter,
  insertParagraph,
  keysOf,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { changedMapping, changedRanges, mapPos } from "@editor-components/core/internal";
import { chainCommands } from "prosemirror-commands";
import type { Node } from "prosemirror-model";
import { Plugin, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { type Folds, flipFold, isToggleAt, isToggleNode, key, type ToggleLabels, toggleFold, toggleFoldAt } from "./fold";
import { deleteEmptyBody, enterAtSummaryEnd, enterAtSummaryStart, joinBackwardAcrossToggle, joinForwardAcrossToggle, splitFoldedSummary } from "./fold-keys";

const english: ToggleLabels = { toggle: "Contents" };

/**
 * The arrow before a summary: a button that says whether its toggle is open, and folds it when
 * pressed; `data-empty` with nothing inside, for a style to draw it fainter.
 */
function arrow(folded: boolean, empty: boolean, labels: ToggleLabels) {
  return (view: EditorView, getPos: () => number | undefined) => {
    const button = view.dom.ownerDocument.createElement("span");
    button.dataset.slot = "toggle-button";
    button.contentEditable = "false";
    button.setAttribute("role", "button");
    button.setAttribute("aria-label", labels.toggle);
    button.setAttribute("aria-expanded", String(!folded));
    if (empty) button.dataset.empty = "";
    // Pressed from the keyboard on its line, as a to-do's box is: focusable, but not a tab stop, as
    // Tab stays in the text.
    button.tabIndex = -1;
    const keys = keysOf(view.state, toggleFold);
    if (keys.length) button.setAttribute("aria-keyshortcuts", ariaKeyShortcuts(keys));
    button.addEventListener("mousedown", (event) => {
      if (event.button !== 0) return;
      // The text keeps its focus and its cursor.
      event.preventDefault();
      const at = getPos();
      if (at === undefined) return;
      const $at = view.state.doc.resolve(at);
      toggleFoldAt($at.before($at.depth - 1))(view.state, view.dispatch);
    });
    return button;
  };
}

/** The line in an open toggle with nothing inside: pressed, it starts the first block there. */
function emptyLine(view: EditorView, getPos: () => number | undefined) {
  const line = view.dom.ownerDocument.createElement("div");
  line.dataset.slot = "toggle-placeholder";
  line.contentEditable = "false";
  line.setAttribute("aria-hidden", "true");
  line.addEventListener("mousedown", (event) => {
    const at = getPos();
    if (event.button !== 0 || at === undefined) return;
    event.preventDefault();
    insertParagraph(at)(view.state, view.dispatch);
    view.focus();
  });
  return line;
}

/** The decorations of the toggles from `from` to `to`: the arrows, `data-folded`, and the line in an empty open one. */
function decorationsBetween(doc: Node, from: number, to: number, folded: ReadonlySet<number>, labels: ToggleLabels): Decoration[] {
  const decorations: Decoration[] = [];
  doc.nodesBetween(from, to, (node, pos, parent) => {
    if (node.isTextblock) return false;
    if (isToggleNode(node, parent) && node.firstChild?.isTextblock) {
      const closed = folded.has(pos);
      const empty = node.childCount === 1;
      if (closed) decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-folded": "" }));
      const key = `toggle-${closed ? "closed" : "open"}${empty ? "-empty" : ""}`;
      decorations.push(Decoration.widget(pos + 2, arrow(closed, empty, labels), { side: -1, key, ignoreSelection: true }));
      if (!closed && empty) decorations.push(Decoration.widget(pos + node.nodeSize - 1, emptyLine, { side: 1, key: "toggle-empty", ignoreSelection: true }));
    }
    return true;
  });
  return decorations;
}

/**
 * The decorations after a change: mapped, and drawn again only for the top-level blocks the change
 * touched. Typing in a page of many blocks walks the one it is in; a page that is one long list
 * at the top level is walked whole.
 */
function redecorate(tr: Transaction, set: DecorationSet, folded: ReadonlySet<number>, labels: ToggleLabels): DecorationSet {
  const { doc } = tr;
  let mapped = set.map(changedMapping(tr), doc);
  for (const range of changedRanges([tr])) {
    const $from = doc.resolve(range.from);
    const $to = doc.resolve(range.to);
    const from = $from.depth ? $from.before(1) : $from.pos;
    const to = $to.depth ? $to.after(1) : $to.pos;
    mapped = mapped.remove(mapped.find(from, to, () => true).filter((d) => d.from >= from && d.to <= to));
    mapped = mapped.add(doc, decorationsBetween(doc, from, to, folded, labels));
  }
  return mapped;
}

/** Unfold every toggle the selection's head is inside, below its summary: what's selected is shown. */
function reveal(tr: Transaction, folded: ReadonlySet<number>): ReadonlySet<number> {
  const { $head } = tr.selection;
  let out: Set<number> | null = null;
  for (let d = $head.depth - 1; d > 0; d--) {
    const pos = $head.before(d);
    if ($head.index(d) > 0 && folded.has(pos)) (out ??= new Set(folded)).delete(pos);
  }
  return out ?? folded;
}

/**
 * Whether `node` is `was` but for its own marks: a block a suggestion strikes out, or marks inserted,
 * where the change took it out and put it back, is still the toggle it was.
 */
const isSameBlock = (node: Node, was: Node) => node.hasMarkup(was.type, was.attrs, node.marks) && node.content.eq(was.content);

/**
 * The folds after `tr`: each mapped, and one whose toggle was deleted kept on the very same node
 * where the change put it back, the nearest to where it was when there are two (a suggestion's
 * struck block and its inserted copy). A fold is the reader's, outside the document, so every
 * change that rebuilds a range around a toggle (moving a block past it, lifting it out of a list,
 * an undo) would drop it; a node is a value, so one equal to it put back is the toggle as it was.
 */
function keptFolds(tr: Transaction, folded: ReadonlySet<number>): Set<number> {
  const mapping = changedMapping(tr);
  const kept = new Set<number>();
  const lost: { near: number; was: Node }[] = [];
  for (const pos of folded) {
    const moved = mapPos(pos, mapping);
    if (moved !== undefined) {
      if (isToggleAt(tr.doc, moved)) kept.add(moved);
    } else {
      const was = tr.before.nodeAt(pos);
      if (was) lost.push({ near: mapping.map(pos, -1), was });
    }
  }
  // Found by value, not identity: a command that rebuilds a list (flat-list's indent) puts back a copy.
  const ranges = lost.length ? changedRanges([tr]) : [];
  for (const { near, was } of lost) {
    let found = -1;
    for (const { from, to } of ranges)
      tr.doc.nodesBetween(from, to, (node, pos) => {
        if (!kept.has(pos) && isSameBlock(node, was) && (found < 0 || Math.abs(pos - near) < Math.abs(found - near))) found = pos;
        return !node.isTextblock;
      });
    if (found >= 0) kept.add(found);
  }
  return kept;
}

const decorateAll = (doc: Node, folded: ReadonlySet<number>, labels: ToggleLabels) =>
  DecorationSet.create(doc, decorationsBetween(doc, 0, doc.content.size, folded, labels));

const foldPlugin = (labels: ToggleLabels) =>
  new Plugin<Folds>({
    key,
    state: {
      init: (_, state) => ({ folded: new Set(), decorations: decorateAll(state.doc, new Set(), labels) }),
      apply(tr, prev) {
        const flips = effectValues(tr, flipFold);
        if (!tr.docChanged && !tr.selectionSet && !flips.length) return prev;
        let folded: ReadonlySet<number> = prev.folded;
        let refold = false;
        if (tr.docChanged && folded.size) {
          const kept = keptFolds(tr, folded);
          refold = kept.size !== folded.size;
          folded = kept;
        }
        // Each flip in turn: two of one toggle leave it as it was.
        for (const flip of flips) {
          const out = new Set(folded);
          if (!out.delete(flip)) out.add(flip);
          folded = out;
          refold = true;
        }
        // An edit can carry the cursor in too, by mapping: Tab moving its line under a folded toggle.
        if ((tr.selectionSet || tr.docChanged) && !flips.length) {
          const shown = reveal(tr, folded);
          refold ||= shown !== folded;
          folded = shown;
        }
        if (!refold && !tr.docChanged) return prev;
        // Folding or unfolding is rare and draws every toggle again; an edit maps them.
        const decorations = refold ? decorateAll(tr.doc, folded, labels) : redecorate(tr, prev.decorations, folded, labels);
        return { folded, decorations };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
  });

/** Folding, its arrows, Enter on a summary, ⌘Enter, Backspace in an empty body and joins at a toggle's edges, for every kind of toggle. Each toggle extension adds it; given twice, the first is kept. */
export const defineFolding = (labels: Partial<ToggleLabels> = {}) =>
  withPriority(
    union(
      definePlugin(foldPlugin({ ...english, ...labels })),
      toggleFold.keymap,
      enter.handler(chainCommands(enterAtSummaryStart, enterAtSummaryEnd, splitFoldedSummary)),
      deleteBackward.handler(chainCommands(deleteEmptyBody, joinBackwardAcrossToggle)),
      deleteForward.handler(joinForwardAcrossToggle),
    ),
    Priority.high,
  );
