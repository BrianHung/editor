import { attributesOf, plugin, changedMapping, changedRanges, setAttributes } from "@editor-components/core";

import type { Mark, Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/** Options for `markdownMarks`. */
export interface MarkdownMarksOptions {
  /**
   * Which marks show their Markdown, and what is drawn before and after each run of one, by the
   * mark's name. Default `**` bold, `*` italic, `` ` `` code and `~~` strike; a mark left out shows none.
   */
  delimiters?: Readonly<Record<string, string>> | undefined;
  /**
   * When they show: `"always"` (the default), around every marked run; or `"at-caret"`, only around
   * the runs the caret is in or beside (or the selection touches), as a composer that hides its
   * Markdown until you edit it does.
   */
  show?: "always" | "at-caret" | undefined;
}

const DELIMITERS: Readonly<Record<string, string>> = { strong: "**", em: "*", code: "`", strike: "~~" };

const key = new PluginKey<DecorationSet>("markdown-marks");

const delimiter = (text: string, edge: "open" | "close") => (view: EditorView) => {
  const span = view.dom.ownerDocument.createElement("span");
  span.dataset.slot = "editor-markdown-mark";
  span.dataset.edge = edge;
  span.setAttribute("aria-hidden", "true");
  span.style.userSelect = "none";
  setAttributes(span, attributesOf(view.state, "editor-markdown-mark", view.state.doc));
  span.textContent = text;
  return span;
};

/**
 * The delimiters of one textblock at `pos`, before and after each run of a mark that `shows` takes
 * (by the run's start and end). At one place, the outer mark (first in the text's set, which is in
 * schema order) opens first and closes last, so they nest as Markdown writes them.
 */
function decorate(
  block: Node,
  pos: number,
  delimiters: Readonly<Record<string, string>>,
  shows: (from: number, to: number) => boolean = () => true,
): Decoration[] {
  const decorations: Decoration[] = [];
  const marked = (mark: Mark, index: number) => index >= 0 && index < block.childCount && mark.isInSet(block.child(index).marks);
  const spec = (text: string, side: number, edge: string) => ({ side, key: `${text}${edge}`, marks: [], ignoreSelection: true });
  block.forEach((child, offset, index) => {
    child.marks.forEach((mark, rank) => {
      const text = delimiters[mark.type.name];
      if (text === undefined || marked(mark, index - 1)) return;
      const start = pos + 1 + offset;
      let last = index;
      let end = start + child.nodeSize;
      while (marked(mark, last + 1)) end += block.child(++last).nodeSize;
      if (!shows(start, end)) return;
      const closing = block.child(last).marks.findIndex((m) => m.eq(mark));
      decorations.push(
        Decoration.widget(start, delimiter(text, "open"), spec(text, rank - 1000, "<")),
        Decoration.widget(end, delimiter(text, "close"), spec(text, 1000 - closing, ">")),
      );
    });
  });
  return decorations;
}

/** The set after `tr`: mapped, and the textblocks its steps touched drawn again. */
function update(set: DecorationSet, tr: Transaction, delimiters: Readonly<Record<string, string>>): DecorationSet {
  const { doc } = tr;
  set = set.map(changedMapping(tr), doc);
  for (const changed of changedRanges([tr])) {
    doc.nodesBetween(Math.max(0, changed.from - 1), Math.min(changed.to + 1, doc.content.size), (node, pos) => {
      if (!node.isTextblock) return true;
      set = set.remove(set.find(pos + 1, pos + node.nodeSize - 1)).add(doc, decorate(node, pos, delimiters));
      return false;
    });
  }
  return set;
}

/** Every marked run's delimiters, kept by the plugin and redrawn where a transaction edits. */
function always(delimiters: Readonly<Record<string, string>>) {
  const all = (doc: Node) => {
    const decorations: Decoration[] = [];
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true;
      decorations.push(...decorate(node, pos, delimiters));
      return false;
    });
    return DecorationSet.create(doc, decorations);
  };
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => all(state.doc),
      apply: (tr, set) => (tr.docChanged ? update(set, tr, delimiters) : set),
    },
    props: { decorations: (state) => key.getState(state) },
  });
}

/** The delimiters of the runs the selection touches, in the one or two textblocks it starts and ends in, drawn for each state. */
function atCaret(delimiters: Readonly<Record<string, string>>) {
  const decorations = ({ doc, selection: { $from, $to, from, to } }: EditorState) => {
    const ends = $from.sameParent($to) ? [$from] : [$from, $to];
    const touched = (start: number, end: number) => start <= to && end >= from;
    const found = ends.flatMap(($end) => ($end.parent.isTextblock ? decorate($end.parent, $end.before(), delimiters, touched) : []));
    return found.length ? DecorationSet.create(doc, found) : DecorationSet.empty;
  };
  return new Plugin({ key, props: { decorations } });
}

/**
 * The Markdown around marked text kept in sight, as a plain-text composer shows it: `**bold**`,
 * `*italic*`, `` `code` ``, `~~struck~~`, each still drawn in its mark; with `show: "at-caret"`, only
 * around the text being edited. The delimiters are `[data-slot="editor-markdown-mark"]` decorations
 * with a `data-edge`, never text to select, copy or delete; the document and what it serializes to
 * are unchanged.
 */
export function markdownMarks({ delimiters = DELIMITERS, show = "always" }: MarkdownMarksOptions = {}) {
  return plugin.of(show === "at-caret" ? atCaret(delimiters) : always(delimiters));
}
