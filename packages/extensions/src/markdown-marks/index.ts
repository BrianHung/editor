import { changedMapping, changedRanges, definePlugin } from "@editor-components/core";
import type { Mark, Node } from "prosemirror-model";
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/** Options for `defineMarkdownMarks`. */
export interface MarkdownMarksOptions {
  /** Each mark's delimiter, by the mark's name. Default `**` bold, `*` italic, `` ` `` code and `~~` strike. */
  delimiters?: Readonly<Record<string, string>> | undefined;
}

const DELIMITERS: Readonly<Record<string, string>> = { strong: "**", em: "*", code: "`", strike: "~~" };

const key = new PluginKey<DecorationSet>("markdown-marks");

const delimiter = (text: string, edge: "open" | "close") => (view: EditorView) => {
  const span = view.dom.ownerDocument.createElement("span");
  span.dataset.slot = "editor-markdown-mark";
  span.dataset.edge = edge;
  span.setAttribute("aria-hidden", "true");
  span.textContent = text;
  return span;
};

/**
 * The delimiters of one textblock at `pos`: before each run of a mark and after it. At one place,
 * the outer mark (first in the text's set, which is in schema order) opens first and closes last,
 * so they nest as Markdown writes them.
 */
function decorate(block: Node, pos: number, delimiters: Readonly<Record<string, string>>): Decoration[] {
  const decorations: Decoration[] = [];
  const marked = (mark: Mark, index: number) => index >= 0 && index < block.childCount && mark.isInSet(block.child(index).marks);
  block.forEach((child, offset, index) => {
    child.marks.forEach((mark, rank) => {
      const text = delimiters[mark.type.name];
      if (text === undefined) return;
      const start = pos + 1 + offset;
      const spec = (side: number, edge: string) => ({ side, key: `${text}${edge}`, marks: [], ignoreSelection: true });
      if (!marked(mark, index - 1)) decorations.push(Decoration.widget(start, delimiter(text, "open"), spec(rank - 1000, "<")));
      if (!marked(mark, index + 1)) decorations.push(Decoration.widget(start + child.nodeSize, delimiter(text, "close"), spec(1000 - rank, ">")));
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

/**
 * The Markdown around marked text kept in sight, as a plain-text composer shows it: `**bold**`,
 * `*italic*`, `` `code` ``, `~~struck~~`, each still drawn in its mark. The delimiters are
 * `[data-slot="editor-markdown-mark"]` decorations with a `data-edge`, never text to select, copy or
 * delete; the document and what it serializes to are unchanged.
 */
export function defineMarkdownMarks({ delimiters = DELIMITERS }: MarkdownMarksOptions = {}) {
  const all = (doc: Node) => {
    const decorations: Decoration[] = [];
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true;
      decorations.push(...decorate(node, pos, delimiters));
      return false;
    });
    return DecorationSet.create(doc, decorations);
  };
  return definePlugin(
    new Plugin<DecorationSet>({
      key,
      state: {
        init: (_, state) => all(state.doc),
        apply: (tr, set) => (tr.docChanged ? update(set, tr, delimiters) : set),
      },
      props: { decorations: (state) => key.getState(state) },
    }),
  );
}
