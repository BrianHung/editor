import { type Command, keymap, nodeSpecs, plugins, union } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedRanges } from "@editor-components/core/internal";

import { chainCommands, exitCode } from "prosemirror-commands";
import { Plugin, TextSelection, type Transaction } from "prosemirror-state";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";
import type { Node } from "prosemirror-model";

/**
 * A line break inside the block, in place of the selected text (Shift+Enter); over a selected node
 * or blocks it does nothing, as other stray keys don't.
 */
export const insertHardBreak: Command = (state, dispatch) => {
  const br = state.schema.nodes.hard_break;
  const { selection } = state;
  const { $from } = selection;
  if (!br || !(selection instanceof TextSelection) || !$from.parent.canReplaceWith($from.index(), $from.index(), br)) return false;
  dispatch?.(state.tr.replaceSelectionWith(br.create()).scrollIntoView());
  return true;
};

/**
 * A newline in the text of a block that isn't code is a line break, as ProseMirror's join and
 * `setBlockType` make one: a range deleted from a paragraph into a code block, or a code block's
 * lines pasted into a paragraph, bring their text as it is, where a newline would show as a break
 * and be written as a space. The peer that made the edit converts it; another's arrives converted.
 */
const newlinesAsBreaks = new Plugin({
  appendTransaction(trs, _before, state) {
    const br = state.schema.linebreakReplacement;
    const local = (tr: Transaction) => tr.docChanged && !isRemoteTransaction(tr, state);
    if (!br || !trs.some(local)) return null;
    const tr = state.tr;
    const seen = new Set<number>();
    // Every textblock an edit touched, whole: a join brings text in beside where it wrote.
    for (const { from, to } of changedRanges(trs, local))
      state.doc.nodesBetween(from, to, (block, start) => {
        if (!block.isTextblock) return true;
        if (seen.has(start) || block.type.spec.code || block.type.whitespace === "pre") return false;
        seen.add(start);
        block.descendants((node, offset, parent) => {
          if (!node.isText || parent?.type.spec.code || parent?.type.whitespace === "pre") return;
          const pos = start + 1 + offset;
          for (const { index } of node.text?.matchAll(/\r?\n|\r/g) ?? []) {
            const at = tr.mapping.map(pos + index);
            const end = tr.mapping.map(pos + index + (node.text?.startsWith("\r\n", index) ? 2 : 1));
            const $at = tr.doc.resolve(at);
            if ($at.parent.canReplaceWith($at.index(), $at.index(), br)) tr.replaceWith(at, end, br.create());
            else tr.insertText(" ", at, end);
          }
        });
        return false;
      });
    return tr.docChanged ? tr : null;
  },
});

/** A line break inside a block: Shift+Enter or ⌘Enter; in a code block, either leaves the block instead. */
export function hardBreak() {
  const key = chainCommands(exitCode, insertHardBreak);
  return union(
    // It stands for a code block's line breaks when code becomes text, so the lines stay lines.
    nodeSpecs.of({
      hard_break: { inline: true, group: "inline", selectable: false, linebreakReplacement: true, parseDOM: [{ tag: "br" }], toDOM: () => ["br"] },
    }),
    keymap.of({ "Shift-Enter": key, "Mod-Enter": key }),
    plugins.of(newlinesAsBreaks),
    hardBreak.markdown,
  );
}

const br = htmlElement("html_br", (tag) => tag === "br");

/** Whether `textblock` is written on one line: a table's cell, or a heading (`# …`). */
const oneLine = (textblock: Node) => !!textblock.type.spec.tableRole || textblock.type.name === "heading";

/**
 * Line breaks as a backslash at the end of the line, or `<br>` where the block is one line: a
 * table's cell, a heading. `<br>` and two trailing spaces read as one too.
 */
hardBreak.markdown = markdownRules.of({
  nodes: {
    hard_break: (state, node, parent, index) => {
      for (let i = index + 1; i < parent.childCount; i++)
        if (parent.child(i).type !== node.type) {
          state.text(oneLine(parent) ? "<br>" : "\\\n", false);
          return;
        }
    },
  },
  tokens: { hardbreak: { node: "hard_break" }, html_br: { node: "hard_break" } },
  plugins: [br],
});
