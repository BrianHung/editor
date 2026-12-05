import { Priority, defineKeymap, definePlugin, union, withPriority } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/**
 * What toggle lists and toggle headings share: a toggle is a block whose first child is its
 * summary and whose other children fold away. Which toggles are folded is this reader's own, kept
 * in the editor's state and never in the document, so folding one never edits the page for others.
 */
interface Folds {
  folded: ReadonlySet<number>;
  /** The arrow in each summary, `data-folded` on folded toggles, and the line in an empty open one. */
  decorations: DecorationSet;
}
const key = new PluginKey<Folds>("toggle-list");

/** Whether `node`, a child of `parent`, is a toggle: an item of a toggle list, or a toggle heading. */
const isToggleNode = (node: Node, parent: Node | null) =>
  node.type.name === "toggle_heading" || (node.type.name === "list_item" && parent?.type.name === "toggle_list");

/** Whether the node at `pos` is a toggle. */
export const isToggleAt = (doc: Node, pos: number) => {
  const node = doc.nodeAt(pos);
  return !!node && isToggleNode(node, doc.resolve(pos).parent);
};

/**
 * Fold or unfold the toggle (a toggle list's item, or a toggle heading) at `pos`. A cursor inside
 * what folds away moves to the end of the summary.
 */
export const toggleFold =
  (pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (!key.getState(state) || !node || !isToggleAt(state.doc, pos)) return false;
    const tr = state.tr.setMeta(key, pos);
    const bodyFrom = pos + 1 + node.firstChild!.nodeSize;
    const { from, to } = state.selection;
    if (!isFolded(state, pos) && to > bodyFrom && from < pos + node.nodeSize) tr.setSelection(TextSelection.create(tr.doc, bodyFrom - 1));
    dispatch?.(tr);
    return true;
  };

/** Whether the toggle at `pos` is folded. */
export const isFolded = (state: EditorState, pos: number) => !!key.getState(state)?.folded.has(pos);

/** The toggle whose summary holds the cursor: its position and node. */
function summaryAt(state: EditorState) {
  const { $from } = state.selection;
  if ($from.depth < 2 || $from.index(-1) !== 0 || !$from.parent.isTextblock) return null;
  const pos = $from.before(-1);
  return isToggleNode($from.node(-1), $from.node(-2)) ? { pos, node: $from.node(-1) } : null;
}

/** ⌘Enter in a toggle's summary folds or unfolds it. */
const foldAtCursor: Command = (state, dispatch) => {
  const summary = summaryAt(state);
  // In code, ⌘Enter is the code block's own (it leaves the block).
  if (!summary || state.selection.$from.parent.type.spec.code) return false;
  return toggleFold(summary.pos)(state, dispatch);
};

/**
 * Enter at the end of a summary: on an open toggle it starts the first block inside, on a folded
 * one the next block after it (another item in a toggle list; a paragraph after a toggle heading).
 * An empty summary is left to the list's own Enter, which leaves the list.
 */
const enterAtSummaryEnd: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const summary = summaryAt(state);
  const paragraph = state.schema.nodes.paragraph;
  if (!summary || !paragraph || !empty || $from.parentOffset !== $from.parent.content.size || $from.parent.content.size === 0) return false;
  const { pos, node } = summary;
  let tr: Transaction;
  let at: number;
  if (!isFolded(state, pos)) {
    at = pos + 1 + node.firstChild!.nodeSize;
    tr = state.tr.insert(at, paragraph.create());
  } else if (node.type.name === "list_item") {
    at = pos + node.nodeSize;
    tr = state.tr.insert(at, node.type.create(null, paragraph.create()));
    at += 1;
  } else {
    at = pos + node.nodeSize;
    const $after = state.doc.resolve(at);
    if (!$after.parent.canReplaceWith($after.index(), $after.index(), paragraph)) return false;
    tr = state.tr.insert(at, paragraph.create());
  }
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView());
  return true;
};

/** The arrow before a summary: a button that says whether its toggle is open, and folds it when pressed. */
function arrow(folded: boolean) {
  return (view: EditorView, getPos: () => number | undefined) => {
    const button = document.createElement("span");
    button.dataset.toggleButton = "";
    button.contentEditable = "false";
    button.setAttribute("role", "button");
    button.setAttribute("aria-label", "Contents");
    button.setAttribute("aria-expanded", String(!folded));
    // Pressed from the keyboard on its line, as a to-do's box is; the arrow itself isn't a tab stop.
    button.setAttribute("aria-keyshortcuts", "Meta+Enter Control+Enter");
    button.addEventListener("mousedown", (event) => {
      if (event.button !== 0) return;
      // The text keeps its focus and its cursor.
      event.preventDefault();
      const at = getPos();
      if (at === undefined) return;
      const $at = view.state.doc.resolve(at);
      toggleFold($at.before($at.depth - 1))(view.state, view.dispatch);
    });
    return button;
  };
}

/** The line in an open toggle with nothing inside: pressed, it starts the first block there. */
function emptyLine(view: EditorView, getPos: () => number | undefined) {
  const line = document.createElement("div");
  line.dataset.togglePlaceholder = "";
  line.contentEditable = "false";
  line.setAttribute("aria-hidden", "true");
  line.addEventListener("mousedown", (event) => {
    const paragraph = view.state.schema.nodes.paragraph;
    const at = getPos();
    if (event.button !== 0 || !paragraph || at === undefined) return;
    event.preventDefault();
    const tr = view.state.tr.insert(at, paragraph.create());
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView());
    view.focus();
  });
  return line;
}

function decorate(doc: Node, folded: ReadonlySet<number>): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos, parent) => {
    if (node.isTextblock) return false;
    if (isToggleNode(node, parent) && node.firstChild?.isTextblock) {
      const closed = folded.has(pos);
      if (closed) decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-folded": "" }));
      decorations.push(Decoration.widget(pos + 2, arrow(closed), { side: -1, key: closed ? "toggle-closed" : "toggle-open", ignoreSelection: true }));
      if (!closed && node.childCount === 1)
        decorations.push(Decoration.widget(pos + node.nodeSize - 1, emptyLine, { side: 1, key: "toggle-empty", ignoreSelection: true }));
    }
    return true;
  });
  return DecorationSet.create(doc, decorations);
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

const foldPlugin = () =>
  new Plugin<Folds>({
    key,
    state: {
      init: (_, state) => ({ folded: new Set(), decorations: decorate(state.doc, new Set()) }),
      apply(tr, prev) {
        const flip = tr.getMeta(key) as number | undefined;
        if (!tr.docChanged && !tr.selectionSet && flip === undefined) return prev;
        let folded: ReadonlySet<number> = prev.folded;
        if (tr.docChanged) folded = new Set([...folded].map((p) => tr.mapping.map(p)).filter((p) => isToggleAt(tr.doc, p)));
        if (flip !== undefined) {
          const out = new Set(folded);
          if (!out.delete(flip)) out.add(flip);
          folded = out;
        }
        if (tr.selectionSet && flip === undefined) folded = reveal(tr, folded);
        if (folded === prev.folded && !tr.docChanged) return prev;
        return { folded, decorations: decorate(tr.doc, folded) };
      },
    },
    props: {
      handleKeyDown(view, event) {
        if (event.key !== "Enter" || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false;
        return enterAtSummaryEnd(view.state, view.dispatch);
      },
      decorations: (state) => key.getState(state)?.decorations,
    },
  });

/** Folding, its arrows and ⌘Enter, for every kind of toggle. Each toggle extension adds it; given twice, the first is kept. */
export const defineFolding = () => withPriority(union(definePlugin(foldPlugin()), defineKeymap({ "Mod-Enter": foldAtCursor })), Priority.high);
