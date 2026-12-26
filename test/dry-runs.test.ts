import { execFileSync } from "node:child_process";
import { join } from "node:path";
import * as autocomplete from "@editor-components/autocomplete";
import { basicSetup } from "@editor-components/basic";
import * as blockSelection from "@editor-components/block-selection";
import * as codeBlock from "@editor-components/code-block";
import * as collaboration from "@editor-components/collaboration";
import * as columns from "@editor-components/columns";
import * as comments from "@editor-components/comments";
import * as composer from "@editor-components/composer";
import * as core from "@editor-components/core";
import type { Command } from "@editor-components/core";
import { insertParagraph } from "@editor-components/core";
import * as embed from "@editor-components/embed";
import * as emoji from "@editor-components/emoji";
import * as blockActions from "@editor-components/extensions/block-actions";
import * as blockTypes from "@editor-components/extensions/block-types";
import * as blockWidth from "@editor-components/extensions/block-width";
import * as callout from "@editor-components/extensions/callout";
import * as color from "@editor-components/extensions/color";
import * as flatList from "@editor-components/extensions/flat-list";
import * as focusMode from "@editor-components/extensions/focus-mode";
import * as heading from "@editor-components/extensions/heading";
import * as invisibleCharacters from "@editor-components/extensions/invisible-characters";
import * as link from "@editor-components/extensions/link";
import * as linkPopover from "@editor-components/link-popover";
import * as textAlign from "@editor-components/extensions/text-align";
import * as toggleHeading from "@editor-components/extensions/collapsible-heading";
import { folding } from "@editor-components/extensions/folding";
import * as find from "@editor-components/find";
import * as math from "@editor-components/math";
import * as media from "@editor-components/media";
import * as mentions from "@editor-components/mentions";
import * as dates from "@editor-components/mentions/dates";
import * as mermaid from "@editor-components/mermaid";
import * as pageAttrs from "@editor-components/page";
import * as review from "@editor-components/review";
import * as table from "@editor-components/table";
import * as toc from "@editor-components/table-of-contents";
import type { Node } from "prosemirror-model";
import { AllSelection, EditorState, NodeSelection, Selection, Transaction } from "prosemirror-state";
import { CellSelection } from "prosemirror-tables";
import { EditorView } from "prosemirror-view";
import { afterAll, expect, test, vi } from "vitest";

/**
 * Upstream commands whose answer is whether a change can be made, so they make it on a transaction
 * to see, each by the name our code calls it by. While one runs, reads of `tr` and steps are its own;
 * an upstream command not listed here is held to the rule like ours. An entry no read needs fails
 * the test. Each is wrapped where its package is mocked below, so no stack is read.
 */
const excuses = vi.hoisted(() => {
  const listed: Record<string, string> = {
    "prosemirror-commands baseKeymap.Enter": "its splitBlock builds state.tr before it decides",
    "prosemirror-commands splitBlockAs": "builds state.tr before it decides",
    "prosemirror-schema-list splitListItem": "builds state.tr before it decides",
    "prosemirror-flat-list createIndentListCommand": "indents on state.tr to see if it can",
    "prosemirror-flat-list createDedentListCommand": "dedents on state.tr to see if it can",
    "prosemirror-flat-list createSplitListCommand": "splits on state.tr to see if it can",
  };
  /** The excused commands running now, innermost last. */
  const running: string[] = [];
  const used = new Set<string>();
  type Run = (...args: never[]) => unknown;
  /** `command`, excused while it runs. */
  const command =
    <C extends Run>(name: string, run: C) =>
    (...args: Parameters<C>) => {
      if (!(name in listed)) throw new Error(`${name} isn't listed`);
      running.push(name);
      try {
        return run(...args);
      } finally {
        running.pop();
      }
    };
  /** `make`, whose commands are excused while they run. */
  const factory =
    <F extends (...args: never[]) => Run>(name: string, make: F) =>
    (...args: Parameters<F>) =>
      command(name, make(...args));
  /** Whether what is happening now is an excused command's: then it counts as used. */
  const inside = () => {
    const name = running.at(-1);
    if (name) used.add(name);
    return !!name;
  };
  return { listed, used, command, factory, inside };
});

vi.mock("prosemirror-commands", async (original) => {
  const actual = await original<typeof import("prosemirror-commands")>();
  const enter = actual.baseKeymap.Enter;
  if (!enter) throw new Error("prosemirror-commands' baseKeymap has no Enter");
  const Enter = excuses.command("prosemirror-commands baseKeymap.Enter", enter);
  return { ...actual, baseKeymap: { ...actual.baseKeymap, Enter }, splitBlockAs: excuses.factory("prosemirror-commands splitBlockAs", actual.splitBlockAs) };
});
vi.mock("prosemirror-schema-list", async (original) => {
  const actual = await original<typeof import("prosemirror-schema-list")>();
  return { ...actual, splitListItem: excuses.factory("prosemirror-schema-list splitListItem", actual.splitListItem) };
});
vi.mock("prosemirror-flat-list", async (original) => {
  const actual = await original<typeof import("prosemirror-flat-list")>();
  const name = (made: string) => `prosemirror-flat-list ${made}`;
  return {
    ...actual,
    createIndentListCommand: excuses.factory(name("createIndentListCommand"), actual.createIndentListCommand),
    createDedentListCommand: excuses.factory(name("createDedentListCommand"), actual.createDedentListCommand),
    createSplitListCommand: excuses.factory(name("createSplitListCommand"), actual.createSplitListCommand),
  };
});

/*
 * Every exported command, asked without `dispatch` (can it run?), only answers, from the state it
 * is given: it makes no state, doesn't throw, reads no `state.tr` and steps no transform, unless an
 * upstream command it calls answers so (`excuses`); given a view, it neither dispatches through it
 * nor focuses it. It runs on a page with nested lists and one with flat lists, without a view and
 * with one. The commands are those `scripts/check-commands.mjs` lists; a creator is given its
 * arguments here, and a new one fails the test until it is.
 *
 * It can't see a document built without a step (`node.replace`, a parse), nor a side effect outside
 * the editor (a store's load): those are for review.
 */

interface Listed {
  kind: "value" | "creator";
  name: string;
  entry: string;
  where: string;
}

const script = join(import.meta.dirname, "../scripts/check-commands.mjs");
const listed: Listed[] = JSON.parse(execFileSync(process.execPath, [script, "--json"], { encoding: "utf8" }));

/** An app's own embed provider, as the package has none: `https://video.example/v/<id>`. */
const player: embed.EmbedProvider = {
  name: "player",
  title: "Player",
  match: (url) => (url.hostname === "video.example" ? { src: `https://player.example${url.pathname}`, aspectRatio: 16 / 9 } : null),
  sandbox: ["allow-scripts"],
};
const VIDEO = "https://video.example/v/abc";

/** Every package's extension, with nested or flat lists. */
const extensionWith = (lists: "nested" | "flat") => [
  lists === "flat" ? basicSetup({ flatList: true }) : basicSetup(),
  autocomplete.autocompletion(),
  blockSelection.blockSelection({ marquee: false }),
  callout.callout(),
  codeBlock.codeBlock(),
  columns.columns(),
  comments.comments(),
  composer.composer({ attachments: true }),
  embed.embed({ providers: [player] }),
  emoji.emoji(),
  find.find(),
  focusMode.focusMode(),
  invisibleCharacters.invisibleCharacters(),
  math.math(),
  media.image(),
  media.video(),
  media.file(),
  mentions.mentions(),
  dates.dateMentions(),
  mermaid.mermaid(),
  pageAttrs.pageAttrs(),
  review.review(),
  review.suggestions(),
  table.table(),
  toc.tableOfContents(),
];

/** A page with every node type in it, so each command meets each node it acts on. */
const content = [
  "<h1>Title</h1>",
  "<p>Some <strong>bold</strong> and <a href='https://example.com'>a link</a>,<br>a <span data-node='mention' data-id='ada'>Ada</span>",
  " on <span data-node='mention' data-kind='date' data-id='2026-01-01' data-date='2026-01-01'>Jan 1</span>",
  " and <span data-node='math-inline'>x^2</span> <img src='https://example.com/i.png'>.</p>",
  "<ul><li><p>one</p><ul><li><p>two</p></li><li><p></p></li></ul></li><li><p></p></li></ul>",
  "<ol><li><p>first</p></li></ol>",
  "<div data-node='checklist-item' data-checked='false'><div data-slot='checklist-text'>to do</div></div>",
  "<ul data-node='toggle-list'><li><p>toggle</p><p>inside</p></li></ul>",
  "<div data-node='toggle-heading'><h2>Section</h2><p>body</p></div>",
  "<blockquote><p>quoted</p></blockquote>",
  "<aside data-node='callout'><div data-slot='callout-body'><p>note</p></div></aside>",
  "<pre><code>const a = 1;\n  b();</code></pre>",
  "<figure data-node='code-figure'><pre data-language='mermaid'><code>graph TD</code></pre><figcaption>flow</figcaption></figure>",
  "<div data-node='math-block'>E = mc^2</div>",
  // Enter at its end makes a block equation.
  "<p>$$</p>",
  "<table><tr><th>a</th><th>b</th></tr><tr><td>c</td><td>d</td></tr></table>",
  "<div data-node='column-list'><div data-node='column'><p>left</p></div><div data-node='column'><p>right</p></div></div>",
  "<figure><img src='https://example.com/a.png'><figcaption>image</figcaption></figure>",
  "<figure data-node='video'><video src='https://example.com/a.mp4'></video></figure>",
  "<div data-node='file'><a href='https://example.com/a.pdf'>a.pdf</a></div>",
  `<figure data-node='embed' data-url='${VIDEO}'></figure>`,
  "<figure data-node='bookmark'><a href='https://example.com'>Example</a></figure>",
  // A link pasted alone on its line, which can become an embed or a bookmark.
  `<p>${VIDEO}</p>`,
  "<nav data-node='table-of-contents'></nav>",
  "<hr>",
  "<p></p>",
].join("");

/** Where the first node passing `test` starts in `doc`, or -1. */
function where(doc: Node, test: (node: Node, parent: Node | null) => boolean): number {
  let found = -1;
  doc.descendants((node, pos, parent) => {
    if (found < 0 && test(node, parent)) found = pos;
    return found < 0;
  });
  return found;
}

/** The page in an editor of `extension`, with a comment, a suggestion and a file in the tray, so commands that take their ids have real ones. */
function pageOf(name: string, extension: core.Extension) {
  let state = core.createState(extension, { content });
  // Applied as a bare state applies it, which records the suggestion as a view does.
  const run = (command: Command) =>
    command(state, (tr) => {
      state = state.apply(tr);
    });
  run(comments.comments.add("comment", { from: 1, to: 6 }));
  run(review.suggestions.propose((state, dispatch) => (dispatch?.(state.tr.insertText("!", 6)), true)));
  run(composer.composer.addAttachments([new File(["a"], "a.txt")]));
  const base = state.apply(state.tr.setSelection(Selection.atStart(state.doc)));
  const first = (type: string) => where(base.doc, (node) => node.type.name === type);
  const link = where(base.doc, (node) => node.type.name === "paragraph" && node.textContent === VIDEO) + 1;
  return {
    name,
    base,
    first,
    tablePos: first("table"),
    codePos: first("code_block"),
    headingPos: first("heading"),
    imagePos: first("image"),
    embedPos: first("embed"),
    bookmarkPos: first("bookmark"),
    columnsPos: first("column_list"),
    mathPos: first("math_inline"),
    datePos: where(base.doc, (node) => node.type.name === "mention" && node.attrs.kind === "date"),
    // A toggle list's item: the nested schema's `list_item` in a `toggle_list`, the flat one's `list` of kind `toggle`.
    togglePos: where(base.doc, (node, parent) => (node.type.name === "list_item" && parent?.type.name === "toggle_list") || node.attrs.kind === "toggle"),
    toggleHeadingPos: first("toggle_heading"),
    commentId: comments.commentsOf(base).comments[0]?.id ?? "",
    suggestionId: review.review.changesOf(base)[0]?.id ?? "",
    attachmentId: composer.composer.attachmentsOf(base)[0]?.id ?? "",
    pasted: { from: link, to: link + VIDEO.length, url: VIDEO },
  };
}
type Page = ReturnType<typeof pageOf>;

const nested = pageOf("nested lists", extensionWith("nested"));
const pages = [nested, pageOf("flat lists", extensionWith("flat"))];

/** The page with the selection in every place it can be, and over blocks, a table's cells, everything; then with find and a review open. */
function states({ base }: Page): [string, EditorState][] {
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
    find.find.openWith("one")(state, (tr) => (next = state.apply(tr)));
    review.review.show("<p>Before</p>")(next, (tr) => (next = next.apply(tr)));
    return [`${name}, find and review open`, next];
  });
  return [...out, ...opened];
}

const lists = (["row", "column"] as const).flatMap((axis) => [0, 1].map((index) => ({ axis, index })));

test.each(pages)("the page with $name holds every node type", (page) => {
  // the page with $name holds every node type, a comment, a suggestion, a file and a pasted link
  const seen = new Set<string>();
  page.base.doc.descendants((node) => void seen.add(node.type.name));
  expect(Object.keys(page.base.schema.nodes).filter((name) => name !== "doc" && !seen.has(name))).toEqual([]);
  expect([page.commentId, page.suggestionId, page.attachmentId].every(Boolean)).toBe(true);
  const { imagePos, embedPos, bookmarkPos, columnsPos, mathPos, datePos, togglePos, toggleHeadingPos } = page;
  expect([imagePos, embedPos, bookmarkPos, columnsPos, mathPos, datePos, togglePos, toggleHeadingPos].every((pos) => pos >= 0)).toBe(true);
  expect(page.base.doc.textBetween(page.pasted.from, page.pasted.to)).toBe(VIDEO);
});

/** Each creator's arguments on a page: the commands made with them, by name. */
const creatorsOn = ({
  first,
  tablePos,
  codePos,
  headingPos,
  imagePos,
  embedPos,
  bookmarkPos,
  columnsPos,
  mathPos,
  datePos,
  togglePos,
  toggleHeadingPos,
  commentId,
  suggestionId,
  attachmentId,
  pasted,
  base,
}: Page): Record<string, () => Command[]> => ({
  "review.accept": () => [review.review.accept(suggestionId)],
  "autocompletion.acceptAt": () => [autocomplete.autocompletion.acceptAt(0)],
  "composer.addAttachments": () => [composer.composer.addAttachments([new File(["a"], "a.txt")])],
  "codeBlock.indentLines": () => [codeBlock.codeBlock.indentLines("\t")],
  "composer.convertAttachmentToText": () => [composer.composer.convertAttachmentToText(attachmentId)],
  "blockActions.insertAt": () => [blockActions.blockActions.insertAt(headingPos), blockActions.blockActions.insertAt(headingPos, { above: true })],
  "comments.add": () => [comments.comments.add(commentId)],
  "table.appendLineAt": () => [table.table.appendLineAt(tablePos, "row"), table.table.appendLineAt(tablePos, "column")],
  "table.clearLineAt": () => lists.map((line) => table.table.clearLineAt(tablePos, line)),
  "table.removeLineAt": () => lists.map((line) => table.table.removeLineAt(tablePos, line)),
  "table.duplicateLineAt": () => lists.map((line) => table.table.duplicateLineAt(tablePos, line)),
  "table.insertLineAt": () => lists.flatMap((line) => [table.table.insertLineAt(tablePos, line, "before"), table.table.insertLineAt(tablePos, line, "after")]),
  "math.closeTo": () => (["before", "after", "select"] as const).map((exit) => math.math.closeTo(exit)),
  "embed.convert": () => [embed.embed.convert("bookmark", embedPos), embed.embed.convert("embed", bookmarkPos)],
  "codeBlock.removeAt": () => [codeBlock.codeBlock.removeAt(codePos)],
  "blockActions.moveOut": () => [blockActions.blockActions.moveOut("elsewhere")],
  "mediaBlock.editCaptionAt": () => [media.mediaBlock.editCaptionAt(imagePos)],
  "review.next": () => [review.review.next, review.review.previous],
  "autocompletion.highlight": () => [autocomplete.autocompletion.highlight(0)],
  "embed.insertBookmark": () => [embed.embed.insertBookmark("https://example.com")],
  "columns.insert": () => [columns.columns.insert(2)],
  "dateMentions.insert": () => [dates.dateMentions.insert("2026-01-01")],
  "embed.insert": () => [embed.embed.insert(VIDEO)],
  "emoji.insert": () => [emoji.emoji.insert("😀")],
  "image.insertInline": () => [media.image.insertInline({ src: "https://example.com/a.png" })],
  "mediaBlock.insert": () => [media.mediaBlock.insert("image", { src: "https://example.com/a.png" })],
  "mentions.insert": () => [mentions.mentions.insert({ id: "ada", label: "Ada" })],
  insertNode: () => [core.insertNode("horizontal_rule")],
  insertParagraph: () => [insertParagraph(headingPos)],
  "table.insert": () => [table.table.insert({ rows: 2, columns: 2 })],
  keepBlockSelection: () => [blockSelection.keepBlockSelection(heading.heading.set({ level: 2 }))],
  "table.moveLineAt": () => (["row", "column"] as const).map((axis) => table.table.moveLineAt(tablePos, { axis, index: 1 }, 0)),
  "codeBlock.openLanguageMenuAt": () => [codeBlock.codeBlock.openLanguageMenuAt(codePos)],
  "autocompletion.openWith": () => [autocomplete.autocompletion.openWith("/")],
  "find.openWith": () => [find.find.openWith("one")],
  "dateMentions.openPickerAt": () => [dates.dateMentions.openPickerAt(datePos)],
  "math.openAt": () => [math.math.openAt(mathPos)],
  "mediaBlock.openPickerAt": () => [media.mediaBlock.openPickerAt(imagePos)],
  "link.pasteAs": () => [link.link.pasteAs("embed", pasted), link.link.pasteAs("link", pasted)],
  "columns.placeBeside": () => [columns.columns.placeBeside({ from: headingPos, to: headingPos + base.doc.child(0).nodeSize, target: codePos, side: "right" })],
  "columns.previewWidths": () => [columns.columns.previewWidths([0.4, 0.6], columnsPos), columns.columns.previewWidths(null, columnsPos)],
  "table.previewResizeAt": () => [table.table.previewResizeAt(tablePos, { row: 1, column: -1 }), table.table.previewResizeAt(tablePos, null)],
  "suggestions.propose": () => [review.suggestions.propose(heading.heading.set({ level: 2 }))],
  "review.reject": () => [review.review.reject(suggestionId)],
  "composer.removeAttachment": () => [composer.composer.removeAttachment(attachmentId)],
  "comments.remove": () => [comments.comments.remove(commentId)],
  "mediaBlock.removeAt": () => [media.mediaBlock.removeAt(imagePos)],
  "table.resizeAt": () => [table.table.resizeAt(tablePos, { row: 1, column: 1 }), table.table.resizeAt(tablePos, { row: -1, column: -1 })],
  "composer.retryAttachment": () => [composer.composer.retryAttachment(attachmentId)],
  "color.remember": () => [color.color.remember({ kind: "background", color: "red" })],
  "tableOfContents.scrollTo": () => [toc.tableOfContents.scrollTo("Title")],
  "blockActions.selectAt": () => [blockActions.blockActions.selectAt(headingPos)],
  "review.select": () => [review.review.select(suggestionId)],
  "table.selectLineAt": () => lists.map((line) => table.table.selectLineAt(tablePos, line)),
  "comments.setActive": () => [comments.comments.setActive(commentId), comments.comments.setActive(null)],
  "color.setBackground": () => [color.color.setBackground("red"), color.color.setBackground(null)],
  "color.setBlock": () => [color.color.setBlock({ color: "red" })],
  setBlockType: () => [core.setBlockType("paragraph")],
  "blockWidth.set": () => [blockWidth.blockWidth.set("wide", tablePos)],
  "codeBlock.setCaption": () => [codeBlock.codeBlock.setCaption("caption", codePos)],
  "codeBlock.setLanguage": () => [codeBlock.codeBlock.setLanguage("ts", codePos)],
  "codeBlock.pickLanguageAt": () => [codeBlock.codeBlock.pickLanguageAt(codePos, "ts")],
  "linkPopover.submit": () => ["https://example.com", "", "words"].map((value) => linkPopover.linkPopover.submit(value)),
  "mermaid.setCodePreview": () => [mermaid.mermaid.setCodePreview("split", codePos)],
  "codeBlock.setWrap": () => [codeBlock.codeBlock.setWrap(true, codePos)],
  "collaborationCursors.set": () => [collaboration.collaborationCursors.set([])],
  "color.set": () => [color.color.set("red"), color.color.set(null)],
  "columns.setWidths": () => [columns.columns.setWidths([1, 2], columnsPos)],
  "comments.set": () => [comments.comments.set([]), comments.comments.set([{ id: commentId, from: 1, to: 3 }])],
  "autocompletion.setList": () => [autocomplete.autocompletion.setList("list"), autocomplete.autocompletion.setList(null)],
  setContent: () => [core.setContent("<p>new</p>")],
  "embed.setAttrs": () => [embed.embed.setAttrs({ align: "start" }, embedPos), embed.embed.setAttrs({ title: "Example" }, bookmarkPos)],
  "find.setQuery": () => [find.find.setQuery("two")],
  "find.setReplacement": () => [find.find.setReplacement("x")],
  "focusMode.set": () => [focusMode.focusMode.set(true)],
  "heading.set": () => [heading.heading.set({ level: 2 })],
  "invisibleCharacters.set": () => [invisibleCharacters.invisibleCharacters.set(true)],
  "link.set": () => [link.link.set("https://example.com")],
  "math.setLatex": () => [math.math.setLatex("x^2")],
  "mode.set": () => [core.mode.set("view"), core.mode.set("edit")],
  "mediaBlock.setAlign": () => [media.mediaBlock.setAlign("start", imagePos)],
  "mediaBlock.setAttrs": () => [media.mediaBlock.setAttrs({ align: "end" }, { pos: imagePos })],
  "mediaBlock.setLink": () => [media.mediaBlock.setLink("https://example.com/a.png")],
  "dateMentions.setDate": () => [dates.dateMentions.setDate("2026-01-02", datePos), dates.dateMentions.setDate({ days: { from: "2026-01-02" } }, datePos)],
  "pageAttrs.set": () => [pageAttrs.pageAttrs.set({ fullWidth: true }), pageAttrs.pageAttrs.set({})],
  "tableOfContents.setColor": () => [toc.tableOfContents.setColor("red", first("table_of_contents"))],
  "textAlign.set": () => [textAlign.textAlign.set("center"), textAlign.textAlign.set(null)],
  setBlockTypeKeepingAttrs: () => [blockTypes.setBlockTypeKeepingAttrs("heading", { level: 2 }), blockTypes.setBlockTypeKeepingAttrs("paragraph")],
  "collapsibleHeading.set": () => [toggleHeading.collapsibleHeading.set({ level: 2 })],
  "review.show": () => [review.review.show("<p>Before</p>")],
  "color.toggleBackground": () => [color.color.toggleBackground("red")],
  toggleBlockType: () => [core.toggleBlockType("heading", { level: 2 })],
  "codeBlock.toggleCaptionAt": () => [codeBlock.codeBlock.toggleCaptionAt(codePos)],
  "codeBlock.toggleWrapAt": () => [codeBlock.codeBlock.toggleWrapAt(codePos)],
  "folding.toggleAt": () => [folding.toggleAt(togglePos), folding.toggleAt(toggleHeadingPos)],
  "heading.toggle": () => [heading.heading.toggle({ level: 2 })],
  "flatList.toggle": () => [flatList.flatList.toggle({ kind: "bullet" })],
  toggleMark: () => [core.toggleMark("bold")],
  "table.toggleHeaderAt": () => [table.table.toggleHeaderAt(tablePos, "row"), table.table.toggleHeaderAt(tablePos, "column")],
  toggleWrap: () => [core.toggleWrap("blockquote")],
  turnInto: () => [
    blockTypes.turnInto(heading.heading.set({ level: 2 })),
    blockTypes.turnInto(flatList.flatList.toggle({ kind: "bullet" }), { into: "list", children: true }),
  ],
  "columns.wrap": () => [columns.columns.wrap(2)],
});

/**
 * Our commands whose answer is whether a change can be made, so they work it out on a transaction,
 * as `splitBlock` does, or on throwaway states, as `Command.sequence` does (the conventions allow
 * those, and nothing else): no dispatch. Listed,
 * so the test fails when one stops needing it and its entry is left here.
 */
const answersOnTransaction: Record<string, string> = {
  "turnInto #2": "extensions: with `children`, the blocks leave only when the command can take them in where they land, which only running it on them says",
  "review.acceptAll": "review: a `Command.sequence`, which runs its steps on throwaway states to answer what running it would",
  "review.rejectAll": "review: a `Command.sequence`, as `acceptAll`",
};

/** Counts, while on, what a dry run must not do anywhere: read `tr`, or step a transform (`new Transform(state.doc)` too). */
const watch = { on: false, reads: 0, steps: 0 };
const transform = Object.getPrototypeOf(Transaction.prototype);
const { step } = transform;
transform.step = function (this: unknown, ...args: unknown[]) {
  if (watch.on && !excuses.inside()) watch.steps++;
  return step.apply(this, args);
};
afterAll(() => {
  transform.step = step;
});

/** A state that counts, on itself alone, the dry run's reads of its `tr` and the states it makes with `apply`, `applyTransaction` or `reconfigure`. */
function watched(state: EditorState) {
  const tr = Object.getOwnPropertyDescriptor(EditorState.prototype, "tr")?.get;
  Object.defineProperty(state, "tr", {
    get() {
      if (watch.on && !excuses.inside()) watch.reads++;
      return tr?.call(state);
    },
  });
  const made = [vi.spyOn(state, "apply"), vi.spyOn(state, "applyTransaction"), vi.spyOn(state, "reconfigure")];
  return {
    state,
    /**
     * Run `command` without `dispatch`, and with `view` when given (a view not in any document,
     * showing this state): what it did that it mustn't, or null when nothing. Through the view it
     * mustn't dispatch or take focus either.
     */
    run(command: Command, view?: EditorView): string | null {
      for (const spy of made) spy.mockClear();
      const touched = view ? [vi.spyOn(view, "dispatch"), vi.spyOn(view, "focus")] : [];
      watch.on = true;
      try {
        command(state, undefined, view);
      } catch (error) {
        return `threw ${error}`;
      } finally {
        watch.on = false;
        for (const spy of touched) spy.mockRestore();
      }
      const states = made.reduce((n, spy) => n + spy.mock.calls.length, 0);
      const viewed = touched.reduce((n, spy) => n + spy.mock.calls.length, 0);
      const { reads, steps } = watch;
      watch.reads = watch.steps = 0;
      if (!reads && !steps && !states && !viewed) return null;
      return `read tr ${reads} times, stepped ${steps} times, made ${states} states, dispatched or focused the view ${viewed} times`;
    },
  };
}

test("every exported command only answers without dispatch", async () => {
  // every command the repo exports, asked without dispatch, with a view or none, only answers
  const values: [string, Command][] = [];
  const creators: string[] = [];
  const missing: string[] = [];
  for (const { kind, name, entry } of listed) {
    if (kind === "creator") {
      if (name in creatorsOn(nested)) creators.push(name);
      else missing.push(name);
      continue;
    }
    const module: Record<string, unknown> = await import(entry);
    // A feature's command is a member of it: `heading.set`.
    const command = name.split(".").reduce<unknown>((on, key) => (on as Record<string, unknown> | undefined)?.[key], module);
    if (typeof command === "function") values.push([name, (state, dispatch, view) => command(state, dispatch, view)]);
    else missing.push(name);
  }
  expect(missing).toEqual([]);

  const create = vi.spyOn(EditorState, "create");
  const failed = new Set<string>();
  for (const page of pages) {
    const made = creatorsOn(page);
    const commands = [...values, ...creators.flatMap((name) => (made[name]?.() ?? []).map((command, i): [string, Command] => [`${name} #${i + 1}`, command]))];
    expect(commands.length).toBeGreaterThan(200);
    const all = states(page).map(([name, state]) => [name, watched(state)] as const);
    // Once with no view, as a menu asks; once with a view that is in no document, as a key binding asks.
    const view = new EditorView(null, { state: page.base });
    for (const withView of [false, true]) {
      for (const [where, { state, run }] of all) {
        if (withView) view.updateState(state);
        for (const [command, dryRun] of commands) {
          if (failed.has(command)) continue;
          create.mockClear();
          const did = run(dryRun, withView ? view : undefined) ?? (create.mock.calls.length ? "created a state" : null);
          if (!did) continue;
          failed.add(command);
          if (!(command in answersOnTransaction)) console.error(`${command} with ${page.name}, ${where}${withView ? ", with a view" : ""}: ${did}`);
        }
      }
    }
    view.destroy();
  }
  create.mockRestore();
  expect([...failed].sort()).toEqual(Object.keys(answersOnTransaction).sort());
  expect(Object.keys(excuses.listed).filter((name) => !excuses.used.has(name))).toEqual([]);
}, 300_000);

// `Command.sequence` answered for the state it started from, `insertNode` said yes wherever, and
// `textAlign.set` took an image's `align` for its own and threw: a menu's answer wasn't the run's.
test("every exported command's dry run says what running it does", async () => {
  // every command, on a spread of selections, is asked and then run: the answer is the run's
  const values: [string, Command][] = [];
  for (const { kind, name, entry } of listed) {
    if (kind === "creator") continue;
    const module: Record<string, unknown> = await import(entry);
    const command = name.split(".").reduce<unknown>((on, key) => (on as Record<string, unknown> | undefined)?.[key], module);
    if (typeof command === "function") values.push([name, (state, dispatch, view) => command(state, dispatch, view)]);
  }
  const wrong = new Set<string>();
  for (const page of pages) {
    const made = creatorsOn(page);
    const commands = [
      ...values,
      ...Object.entries(made).flatMap(([name, make]) => make().map((command, i): [string, Command] => [`${name} #${i + 1}`, command])),
    ];
    const all = states(page).filter(([name], i) => !name.startsWith("cursor") || i % 5 === 0);
    for (const [where, state] of all) {
      for (const [command, run] of commands) {
        if (wrong.has(command)) continue;
        const asked = run(state);
        let ran: boolean;
        try {
          ran = run(state, () => {});
        } catch (error) {
          ran = false;
          if (asked) console.error(`${command} with ${page.name}, ${where}: threw ${error}`);
        }
        if (asked === ran) continue;
        wrong.add(command);
        console.error(`${command} with ${page.name}, ${where}: asked ${asked}, ran ${ran}`);
      }
    }
  }
  expect([...wrong]).toEqual([]);
}, 300_000);
