import * as autocomplete from "@editor-components/autocomplete";
import * as blockHandle from "@editor-components/block-handle";
import * as blockIds from "@editor-components/block-ids";
import * as blockSelection from "@editor-components/block-selection";
import * as characterCount from "@editor-components/character-count";
import * as codeBlock from "@editor-components/code-block";
import * as columns from "@editor-components/columns";
import * as comments from "@editor-components/comments";
import * as core from "@editor-components/core";
import * as embed from "@editor-components/embed";
import * as emoji from "@editor-components/emoji";
import * as blockActions from "@editor-components/extensions/block-actions";
import * as blockKeys from "@editor-components/extensions/block-keys";
import * as blockquote from "@editor-components/extensions/blockquote";
import * as bold from "@editor-components/extensions/bold";
import * as callout from "@editor-components/extensions/callout";
import * as checklist from "@editor-components/extensions/checklist";
import * as clickBelow from "@editor-components/extensions/click-below";
import * as code from "@editor-components/extensions/code";
import * as color from "@editor-components/extensions/color";
import * as flatList from "@editor-components/extensions/flat-list";
import * as focusMode from "@editor-components/extensions/focus-mode";
import * as hardBreak from "@editor-components/extensions/hard-break";
import * as heading from "@editor-components/extensions/heading";
import * as history from "@editor-components/extensions/history";
import * as horizontalRule from "@editor-components/extensions/horizontal-rule";
import * as invisibleCharacters from "@editor-components/extensions/invisible-characters";
import * as italic from "@editor-components/extensions/italic";
import * as link from "@editor-components/extensions/link";
import * as list from "@editor-components/extensions/list";
import * as strike from "@editor-components/extensions/strike";
import * as subscript from "@editor-components/extensions/subscript";
import * as superscript from "@editor-components/extensions/superscript";
import * as textAlign from "@editor-components/extensions/text-align";
import * as toggleHeading from "@editor-components/extensions/toggle-heading";
import * as toggleList from "@editor-components/extensions/toggle-list";
import * as underline from "@editor-components/extensions/underline";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import * as find from "@editor-components/find";
import * as linkPopover from "@editor-components/link-popover";
import * as math from "@editor-components/math";
import * as mentions from "@editor-components/mentions";
import * as mermaid from "@editor-components/mermaid";
import * as review from "@editor-components/review";
import * as table from "@editor-components/table";
import * as toc from "@editor-components/toc";
import * as toolbar from "@editor-components/toolbar";
import { AllSelection, type Command, type EditorState, NodeSelection, Selection } from "prosemirror-state";
import { CellSelection } from "prosemirror-tables";
import { expect, test } from "vitest";
import { commandsIn, dryRunsThatApply } from "../src";

const modules = {
  autocomplete,
  blockHandle,
  blockIds,
  blockSelection,
  characterCount,
  codeBlock,
  columns,
  comments,
  core,
  embed,
  emoji,
  blockActions,
  blockKeys,
  blockquote,
  bold,
  callout,
  checklist,
  clickBelow,
  code,
  color,
  flatList,
  focusMode,
  hardBreak,
  heading,
  history,
  horizontalRule,
  invisibleCharacters,
  italic,
  link,
  list,
  strike,
  subscript,
  superscript,
  textAlign,
  toggleHeading,
  toggleList,
  underline,
  find,
  linkPopover,
  math,
  mentions,
  mermaid,
  review,
  table,
  toc,
  toolbar,
};

const extension = core.union(
  defineBasicExtension(),
  blockIds.defineBlockIds(),
  blockSelection.defineBlockSelection({ marquee: false }),
  codeBlock.defineCodeBlock(),
  comments.defineComments(),
  embed.defineEmbed(),
  find.defineFind(),
  math.defineMath(),
  mentions.defineMentions(),
  review.defineReview(),
  review.defineSuggestions(),
  table.defineTable(),
  toc.defineTableOfContents(),
);

const content = [
  "<h1>Title</h1>",
  "<p>Some <strong>bold</strong> and <a href='https://example.com'>a link</a>.</p>",
  "<ul><li><p>one</p><ul><li><p>two</p></li><li><p></p></li></ul></li><li><p></p></li></ul>",
  "<ol><li><p>first</p></li></ol>",
  "<blockquote><p>quoted</p></blockquote>",
  "<pre><code>const a = 1;</code></pre>",
  "<table><tr><th>a</th><th>b</th></tr><tr><td>c</td><td>d</td></tr></table>",
  "<hr>",
  "<p></p>",
].join("");

/** The page with the selection in every place it can be, and over every block, a table's cells, everything. */
function states(): [string, EditorState][] {
  const base = core.createState(extension, { content });
  const { doc } = base;
  const out: [string, EditorState][] = [];
  const at = (name: string, selection: Selection) => out.push([name, base.apply(base.tr.setSelection(selection))]);
  for (let pos = 0; pos <= doc.content.size; pos++) at(`cursor ${pos}`, Selection.near(doc.resolve(pos)));
  doc.descendants((node, pos) => {
    if (NodeSelection.isSelectable(node)) at(`node ${pos}`, NodeSelection.create(doc, pos));
  });
  at("all", new AllSelection(doc));
  at("blocks", blockSelection.BlockSelection.create(doc, 0, doc.child(0).nodeSize + doc.child(1).nodeSize));
  doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    const cells: number[] = [];
    node.descendants((cell, offset) =>
      cell.type.spec.tableRole?.includes("cell") || cell.type.spec.tableRole?.includes("header") ? (cells.push(pos + 1 + offset), false) : true,
    );
    at("cells", new CellSelection(doc.resolve(cells[0] ?? 0), doc.resolve(cells.at(-1) ?? 0)));
    return false;
  });
  // Find open on a word, and a review shown.
  const opened = out.map(([name, state]): [string, EditorState] => {
    let next = state;
    find.openFindWith("one")(state, (tr) => (next = state.apply(tr)));
    review.showReview("<p>Before</p>")(next, (tr) => (next = next.apply(tr)));
    return [`${name}, find and review open`, next];
  });
  return [...out, ...opened];
}

/** Creators the scan can't call bare, with arguments. */
function withArguments(state: EditorState): [string, Command][] {
  let tablePos = -1;
  state.doc.descendants((node, pos) => (node.type.name === "table" ? ((tablePos = pos), false) : tablePos < 0));
  const lines = (["row", "column"] as const).flatMap((axis) => [0, 1].map((index) => ({ axis, index })));
  const actions = ["before", "after", "duplicate", "clear", "delete"] as const;
  return [
    ...lines.flatMap((line) =>
      actions.map((action): [string, Command] => [`actOnTableLine(${line.axis} ${line.index}, ${action})`, table.actOnTableLine(tablePos, line, action)]),
    ),
    ...(["row", "column"] as const).flatMap((axis): [string, Command][] => [
      [`toggleTableHeader(${axis})`, table.toggleTableHeader(tablePos, axis)],
      [`appendTableLine(${axis})`, table.appendTableLine(tablePos, axis)],
      [`moveTableLine(${axis})`, table.moveTableLine(tablePos, { axis, index: 1 }, 0)],
    ]),
    ["resizeTable", table.resizeTable(tablePos, { row: 1, column: 1 })],
    ["keepBlockSelection(setHeading)", blockSelection.keepBlockSelection(heading.setHeading({ level: 2 }))],
    ["setFindReplacement", find.setFindReplacement("x")],
    ["selectChange(1)", review.selectChange(1)],
    ["addComment", comments.addComment("c")],
  ];
}

test("every command, asked without dispatch, only answers: it makes no state", () => {
  const all = states();
  const [, first] = all[0]!;
  const commands = [
    ...Object.entries(modules).flatMap(([name, module]) => commandsIn(module, first).map(([command, run]): [string, Command] => [`${name}.${command}`, run])),
    ...withArguments(first),
  ];
  expect(commands.length).toBeGreaterThan(100);
  expect(dryRunsThatApply(all, commands)).toEqual([]);
}, 120_000);
