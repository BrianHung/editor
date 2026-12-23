import { correction, type Extension, nodeSpecs, union, Command, changedRanges, Prec } from "@editor-components/core";
import { chainCommands, exitCode } from "prosemirror-commands";
import { markdownRule, htmlElement } from "@editor-components/markdown/rules";
import type { Node, NodeSpec } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";

/**
 * @internal A line break inside the block, in place of the selected text (Shift+Enter); over a selected node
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

const br = htmlElement("html_br", (tag) => tag === "br");

/**
 * A newline in the text of a block that isn't code is a line break, as ProseMirror's join and
 * `setBlockType` make one: a range deleted from a paragraph into a code block, or a code block's
 * lines pasted into a paragraph, bring their text as it is, where a newline would show as a break
 * and be written as a space. The edit that brings one converts it (`correction`).
 */
const newlinesAsBreaks = correction.of((tr) => {
  if (!tr.docChanged) return;
  const { doc } = tr;
  const br = doc.type.schema.linebreakReplacement;
  if (!br) return;
  const start = tr.steps.length;
  const map = (pos: number) => tr.mapping.slice(start).map(pos);
  const seen = new Set<number>();
  // Every textblock the edit touched, whole: a join brings text in beside where it wrote.
  for (const { from, to } of changedRanges([tr]))
    doc.nodesBetween(from, to, (block, at) => {
      if (!block.isTextblock) return true;
      if (seen.has(at) || block.type.spec.code || block.type.whitespace === "pre") return false;
      seen.add(at);
      block.descendants((node, offset, parent) => {
        if (!node.isText || parent?.type.spec.code || parent?.type.whitespace === "pre") return;
        const pos = at + 1 + offset;
        for (const { index } of node.text?.matchAll(/\r?\n|\r/g) ?? []) {
          const from = map(pos + index);
          const end = map(pos + index + (node.text?.startsWith("\r\n", index) ? 2 : 1));
          const $from = tr.doc.resolve(from);
          if ($from.parent.canReplaceWith($from.index(), $from.index(), br)) tr.replaceWith(from, end, br.create());
          else tr.insertText(" ", from, end);
        }
      });
      return false;
    });
});

// One object for every call, so adding the feature twice adds one spec.
const hardBreakSpecs = {
  hard_break: { inline: true, group: "inline", selectable: false, linebreakReplacement: true, parseDOM: [{ tag: "br" }], toDOM: () => ["br"] },
} satisfies Record<string, NodeSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** A line break inside a block: Shift+Enter or ⌘Enter; in a code block, either leaves the block instead. */
export function hardBreak(): Extension {
  return (made ??= union(
    // It stands for a code block's line breaks when code becomes text, so the lines stay lines.
    nodeSpecs.of(hardBreakSpecs),
    hardBreak.insert.keyBinding,
    newlinesAsBreaks,
    hardBreak.markdown,
  ));
}

/**
 * A line break inside the block, in place of the selected text: Shift+Enter and ⌘Enter, a named
 * command. In a code block it leaves the block instead (`exitCode`).
 */
hardBreak.insert = Command.define({
  name: "insertHardBreak",
  keys: ["Shift-Enter", "Mod-Enter"],
  prec: Prec.default,
  fallback: chainCommands(exitCode, insertHardBreak),
});

/** Whether `textblock` is written on one line: a table's cell, or a heading (`# …`). */
const oneLine = (textblock: Node) => !!textblock.type.spec.tableRole || textblock.type.name === "heading";

/**
 * Line breaks as a backslash at the end of the line, or `<br>` where the block is one line: a
 * table's cell, a heading. `<br>` and two trailing spaces read as one too.
 */
hardBreak.markdown = markdownRule.of({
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
