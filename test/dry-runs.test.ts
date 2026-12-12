import { execFileSync } from "node:child_process";
import { join } from "node:path";
import * as autocomplete from "@editor-components/autocomplete";
import { defineBasicExtension } from "@editor-components/basic";
import * as blockSelection from "@editor-components/block-selection";
import * as codeBlock from "@editor-components/code-block";
import * as collaboration from "@editor-components/collaboration";
import * as columns from "@editor-components/columns";
import * as comments from "@editor-components/comments";
import * as composer from "@editor-components/composer";
import * as core from "@editor-components/core";
import * as embed from "@editor-components/embed";
import * as emoji from "@editor-components/emoji";
import * as blockActions from "@editor-components/extensions/block-actions";
import * as blockTypes from "@editor-components/extensions/block-types";
import * as blockWidth from "@editor-components/extensions/block-width";
import * as color from "@editor-components/extensions/color";
import * as flatList from "@editor-components/extensions/flat-list";
import * as focusMode from "@editor-components/extensions/focus-mode";
import * as heading from "@editor-components/extensions/heading";
import * as invisibleCharacters from "@editor-components/extensions/invisible-characters";
import * as link from "@editor-components/extensions/link";
import * as textAlign from "@editor-components/extensions/text-align";
import * as toggleHeading from "@editor-components/extensions/toggle-heading";
import * as find from "@editor-components/find";
import * as math from "@editor-components/math";
import * as media from "@editor-components/media";
import * as mentions from "@editor-components/mentions";
import * as dates from "@editor-components/mentions/dates";
import * as mermaid from "@editor-components/mermaid";
import * as page from "@editor-components/page";
import * as review from "@editor-components/review";
import * as table from "@editor-components/table";
import * as toc from "@editor-components/toc";
import { AllSelection, type Command, EditorState, NodeSelection, Selection } from "prosemirror-state";
import { CellSelection } from "prosemirror-tables";
import { expect, test, vi } from "vitest";

/*
 * Every exported command, asked without `dispatch` (can it run?), only answers, from the state it
 * is given: it makes no state and doesn't throw, and reads no `state.tr` unless its answer is the
 * change itself (`transformToAnswer`). The commands are those `scripts/check-commands.mjs` lists; a
 * creator is given its arguments here, and a new one fails the test until it is.
 */

interface Listed {
  kind: "value" | "creator";
  name: string;
  entry: string;
  where: string;
}

const script = join(import.meta.dirname, "../scripts/check-commands.mjs");
const listed: Listed[] = JSON.parse(execFileSync(process.execPath, [script, "--json"], { encoding: "utf8" }));

const extension = core.union(
  defineBasicExtension(),
  autocomplete.defineAutocomplete(),
  blockSelection.defineBlockSelection({ marquee: false }),
  codeBlock.defineCodeBlock(),
  columns.defineColumns(),
  comments.defineComments(),
  composer.defineComposer({ attachments: true }),
  embed.defineEmbed(),
  emoji.defineEmoji(),
  find.defineFind(),
  math.defineMath(),
  media.defineImage(),
  mentions.defineMentions(),
  dates.defineDateMentions(),
  mermaid.defineMermaid(),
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
  "<pre><code>const a = 1;\n  b();</code></pre>",
  "<table><tr><th>a</th><th>b</th></tr><tr><td>c</td><td>d</td></tr></table>",
  "<hr>",
  "<p></p>",
].join("");

const base = core.createState(extension, { content });

/** Where the first node of a type starts in the page, or -1. */
function first(type: string): number {
  let found = -1;
  base.doc.descendants((node, pos) => {
    if (found < 0 && node.type.name === type) found = pos;
    return found < 0;
  });
  return found;
}

/** The page with the selection in every place it can be, and over blocks, a table's cells, everything; then with find and a review open. */
function states(): [string, EditorState][] {
  const { doc } = base;
  const out: [string, EditorState][] = [];
  const at = (name: string, selection: Selection) => out.push([name, base.apply(base.tr.setSelection(selection))]);
  for (let pos = 0; pos <= doc.content.size; pos++) at(`cursor ${pos}`, Selection.near(doc.resolve(pos)));
  doc.descendants((node, pos) => {
    if (NodeSelection.isSelectable(node)) at(`node ${pos}`, NodeSelection.create(doc, pos));
  });
  at("all", new AllSelection(doc));
  at("blocks", blockSelection.BlockSelection.create(doc, 0, doc.child(0).nodeSize + doc.child(1).nodeSize));
  const cells: number[] = [];
  doc.descendants((node, pos) => (node.type.spec.tableRole?.endsWith("cell") ? (cells.push(pos), false) : true));
  at("cells", new CellSelection(doc.resolve(cells[0] ?? 0), doc.resolve(cells.at(-1) ?? 0)));
  const opened = out.map(([name, state]): [string, EditorState] => {
    let next = state;
    find.openFindWith("one")(state, (tr) => (next = state.apply(tr)));
    review.showReview("<p>Before</p>")(next, (tr) => (next = next.apply(tr)));
    return [`${name}, find and review open`, next];
  });
  return [...out, ...opened];
}

const tablePos = first("table");
const codePos = first("code_block");
const headingPos = first("heading");
const lists = (["row", "column"] as const).flatMap((axis) => [0, 1].map((index) => ({ axis, index })));
const pasted = { from: 0, to: 0, url: "https://example.com" };

/** Each creator's arguments: the commands made with them, by name. */
const creators: Record<string, () => Command[]> = {
  acceptChange: () => [review.acceptChange("c")],
  acceptCompletionAt: () => [autocomplete.acceptCompletionAt(0)],
  actOnTableLine: () =>
    lists.flatMap((line) => (["before", "after", "duplicate", "clear", "delete"] as const).map((action) => table.actOnTableLine(tablePos, line, action))),
  addAttachments: () => [composer.addAttachments([new File(["a"], "a.txt")])],
  addBlock: () => [blockActions.addBlock(headingPos), blockActions.addBlock(headingPos, { above: true })],
  addComment: () => [comments.addComment("c")],
  appendTableLine: () => [table.appendTableLine(tablePos, "row"), table.appendTableLine(tablePos, "column")],
  changeMentionDate: () => [dates.changeMentionDate(0, { days: { from: "2026-01-02" } })],
  closeMathTo: () => (["before", "after", "select"] as const).map((exit) => math.closeMathTo(exit)),
  configureComposer: () => [composer.configureComposer({ editing: true, placeholder: "Message" })],
  configureEmojiCompletions: () => [emoji.configureEmojiCompletions({ limit: 3 })],
  convertEmbed: () => [embed.convertEmbed("bookmark", 0)],
  defineCommand: () => [core.defineCommand({ name: "dryRunCheck" })],
  deleteCodeBlockAt: () => [codeBlock.deleteCodeBlockAt(codePos)],
  editMediaCaptionAt: () => [media.editMediaCaptionAt(0)],
  highlightCompletion: () => [autocomplete.highlightCompletion(0)],
  insertBookmark: () => [embed.insertBookmark("https://example.com")],
  insertColumns: () => [columns.insertColumns(2)],
  insertDateMention: () => [dates.insertDateMention("2026-01-01")],
  insertEmbed: () => [embed.insertEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ")],
  insertEmoji: () => [emoji.insertEmoji("😀")],
  insertImageInline: () => [media.insertImageInline({ src: "https://example.com/a.png" })],
  insertMedia: () => [media.insertMedia("image", { src: "https://example.com/a.png" })],
  insertMention: () => [mentions.insertMention({ id: "ada", label: "Ada" })],
  insertNode: () => [core.insertNode("horizontal_rule")],
  insertParagraph: () => [core.insertParagraph(headingPos)],
  insertTable: () => [table.insertTable({ rows: 2, columns: 2 })],
  keepBlockSelection: () => [blockSelection.keepBlockSelection(heading.setHeading({ level: 2 }))],
  moveBlock: () => [blockActions.moveBlock(-1), blockActions.moveBlock(1)],
  moveTableLine: () => (["row", "column"] as const).map((axis) => table.moveTableLine(tablePos, { axis, index: 1 }, 0)),
  openCodeLanguageMenuAt: () => [codeBlock.openCodeLanguageMenuAt(codePos)],
  openCompletionWith: () => [autocomplete.openCompletionWith("/")],
  openFindWith: () => [find.openFindWith("one")],
  openMath: () => [math.openMath(0)],
  openMediaPickerAt: () => [media.openMediaPickerAt(0)],
  pasteAs: () => [embed.pasteAs("embed", pasted)],
  pasteLinkAs: () => [link.pasteLinkAs("url", pasted)],
  placeBeside: () => [columns.placeBeside({ from: headingPos, to: headingPos + base.doc.child(0).nodeSize, target: codePos, side: "right" })],
  previewTableResize: () => [table.previewTableResize(tablePos, { row: 1, column: -1 }), table.previewTableResize(tablePos, null)],
  proposeEdit: () => [review.proposeEdit(heading.setHeading({ level: 2 }))],
  rejectChange: () => [review.rejectChange("c")],
  removeAttachment: () => [composer.removeAttachment("a")],
  removeComment: () => [comments.removeComment("c")],
  removeMediaAt: () => [media.removeMediaAt(0)],
  resizeTable: () => [table.resizeTable(tablePos, { row: 1, column: 1 }), table.resizeTable(tablePos, { row: -1, column: -1 })],
  retryAttachment: () => [composer.retryAttachment("a")],
  scrollToHeading: () => [toc.scrollToHeading("Title")],
  selectBlock: () => [blockActions.selectBlock(headingPos)],
  selectChange: () => [review.selectChange(1), review.selectChange(-1), review.selectChange("c")],
  selectTableLine: () => lists.map((line) => table.selectTableLine(tablePos, line)),
  sequence: () => [core.sequence(heading.setHeading({ level: 2 }), core.toggleMark("bold"))],
  setActiveComment: () => [comments.setActiveComment(null)],
  setBackground: () => [color.setBackground("red"), color.setBackground(null)],
  setBlockColor: () => [color.setBlockColor({ color: "red" })],
  setBlockType: () => [core.setBlockType("paragraph")],
  setBlockWidth: () => [blockWidth.setBlockWidth("wide", tablePos)],
  setCodeCaption: () => [codeBlock.setCodeCaption("caption", codePos)],
  setCodeLanguage: () => [codeBlock.setCodeLanguage("ts", codePos)],
  setCodePreview: () => [mermaid.setCodePreview("split", codePos)],
  setCodeWrap: () => [codeBlock.setCodeWrap(true, codePos)],
  setCollaborators: () => [collaboration.setCollaborators([])],
  setColor: () => [color.setColor("red"), color.setColor(null)],
  setColumnWidths: () => [columns.setColumnWidths([1, 1], 0)],
  setComments: () => [comments.setComments([])],
  setCompletionList: () => [autocomplete.setCompletionList("list"), autocomplete.setCompletionList(null)],
  setContent: () => [core.setContent("<p>new</p>")],
  setCursor: () => [core.setCursor(3)],
  setEmbedAttrs: () => [embed.setEmbedAttrs({}, 0)],
  setFindQuery: () => [find.setFindQuery("two")],
  setFindReplacement: () => [find.setFindReplacement("x")],
  setFocusMode: () => [focusMode.setFocusMode(true)],
  setHeading: () => [heading.setHeading({ level: 2 })],
  setInvisibleCharacters: () => [invisibleCharacters.setInvisibleCharacters(true)],
  setLink: () => [link.setLink("https://example.com")],
  setMathSource: () => [math.setMathSource("x^2")],
  setMediaAlign: () => [media.setMediaAlign("center", 0)],
  setMediaAttrs: () => [media.setMediaAttrs({ align: "center" }, 0)],
  setMediaLink: () => [media.setMediaLink("https://example.com/a.png")],
  setMentionDate: () => [dates.setMentionDate(0, "2026-01-01")],
  setPageAttrs: () => [page.setPageAttrs({})],
  setTableOfContentsColor: () => [toc.setTableOfContentsColor("red", 0)],
  setTextAlign: () => [textAlign.setTextAlign("center"), textAlign.setTextAlign(null)],
  setToggleHeading: () => [toggleHeading.setToggleHeading({ level: 2 })],
  showReview: () => [review.showReview("<p>Before</p>")],
  supplyEmojiStore: () => [],
  toggleBackground: () => [color.toggleBackground("red")],
  toggleBlockType: () => [core.toggleBlockType("heading", { level: 2 })],
  toggleCodeCaptionAt: () => [codeBlock.toggleCodeCaptionAt(codePos)],
  toggleCodeWrapAt: () => [codeBlock.toggleCodeWrapAt(codePos)],
  toggleFold: () => [flatList.toggleFold(0)],
  toggleHeading: () => [heading.toggleHeading({ level: 2 })],
  toggleList: () => [flatList.toggleList({ kind: "bullet" })],
  toggleMark: () => [core.toggleMark("bold")],
  toggleTableHeader: () => [table.toggleTableHeader(tablePos, "row"), table.toggleTableHeader(tablePos, "column")],
  toggleWrap: () => [core.toggleWrap("blockquote")],
  turnInto: () => [blockTypes.turnInto(heading.setHeading({ level: 2 }))],
  wrapIn: () => [core.wrapIn("blockquote")],
  wrapInColumns: () => [columns.wrapInColumns(2)],
};

/**
 * Commands whose answer is whether a change can be made, so they make it on a transaction to see,
 * as prosemirror-commands' `splitBlock` and prosemirror-schema-list's `splitListItem` do. They
 * still make no state.
 */
const transformToAnswer: Record<string, string> = {
  enter: "prosemirror-commands' splitBlock",
  newLine: "prosemirror-commands' splitBlock",
  continueList: "prosemirror-schema-list's splitListItem",
  continueOrLeaveList: "prosemirror-schema-list's splitListItem",
  toggleBulletList: "the wrapping of the paragraph a heading would be",
  toggleOrderedList: "the wrapping of the paragraph a heading would be",
  toggleToggleList: "the wrapping of the paragraph a heading would be",
  "moveTableLine #2": "prosemirror-tables' moveTableColumn",
  "turnInto #1": "the command asked of the blocks out of their wrappers",
};

/** Dry runs still to fix, each in the package named: listed, so the test fails when one is fixed and its entry is left here. */
const owed: Record<string, string> = {
  "turnInto #1": "core: lifts the blocks out of their wrappers on a state of its own, to ask the command of it",
};

/**
 * A state that counts, on itself alone, what a dry run must not do: read `tr`, or make a state with
 * `apply`, `applyTransaction` or `reconfigure`.
 */
function watched(state: EditorState) {
  let reads = 0;
  const tr = Object.getOwnPropertyDescriptor(EditorState.prototype, "tr")?.get;
  Object.defineProperty(state, "tr", {
    get() {
      reads++;
      return tr?.call(state);
    },
  });
  const made = [vi.spyOn(state, "apply"), vi.spyOn(state, "applyTransaction"), vi.spyOn(state, "reconfigure")];
  return {
    state,
    /** What it did since it was last asked that `command` mustn't, or null when nothing. */
    done(command: string): string | null {
      const states = made.reduce((n, spy) => n + spy.mock.calls.length, 0);
      for (const spy of made) spy.mockClear();
      const read = reads && !(command in transformToAnswer) ? reads : 0;
      reads = 0;
      return read || states ? `read tr ${read} times, made ${states} states` : null;
    },
  };
}

test("every command the repo exports, asked without dispatch, only answers", async () => {
  const commands: [string, Command][] = [];
  const missing: string[] = [];
  for (const { kind, name, entry } of listed) {
    if (kind === "creator") {
      const make = creators[name];
      if (make) commands.push(...make().map((command, i): [string, Command] => [`${name} #${i + 1}`, command]));
      else missing.push(name);
      continue;
    }
    const module: Record<string, unknown> = await import(entry);
    const command = module[name];
    if (typeof command === "function") commands.push([name, (state, dispatch, view) => command(state, dispatch, view)]);
    else missing.push(name);
  }
  expect(missing).toEqual([]);
  expect(commands.length).toBeGreaterThan(200);

  const create = vi.spyOn(EditorState, "create");
  const all = states().map(([name, state]) => [name, watched(state)] as const);
  const failed: string[] = [];
  for (const [command, run] of commands) {
    for (const [where, { state, done }] of all) {
      create.mockClear();
      let threw: unknown = null;
      try {
        run(state);
      } catch (error) {
        threw = error;
      }
      const did = done(command);
      if (threw || did || create.mock.calls.length) {
        failed.push(command);
        if (!(command in owed)) console.error(`${command} in ${where}: ${threw ? `threw ${threw}` : (did ?? "created a state")}`);
        break;
      }
    }
  }
  create.mockRestore();
  expect(failed).toEqual(Object.keys(owed));
}, 300_000);
