import { type Extension, facetValue, plugins, Prec, union } from "@editor-components/core";
import { isInCode, sameFor, leafText } from "@editor-components/core/internal";
import { Fragment, type Schema, Slice, DOMSerializer, type Node, type ResolvedPos } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import type { ColorResolver, Palette } from "../color";
import { parsersOf, pastedBlockParsers, pastedInlineParsers, pasteSourceReaders } from "./pasted-blocks";
import { colorSerializer } from "../color/values";
import { checkboxInput, checklistAttrsOf, isTaskItem } from "../utils/task";
import { flatListAttrsOf } from "../flat-list/attrs";
import { list as lists } from "../list";
import { monospaceCode, cleanGoogleDocs, cleanNotionHTML, cleanWord } from "./formats";

/** To-dos in a row as one `<ul>` of checkbox items, which GitHub, Markdown and Notion read. */
function todosAsList(root: DocumentFragment | HTMLElement, doc: Document) {
  for (const todo of [...root.querySelectorAll("div[data-node=checklist_item]")]) {
    const previous = todo.previousElementSibling;
    let list = previous?.matches("ul[data-slot=checklist-list]") ? previous : null;
    if (!list) {
      list = doc.createElement("ul");
      list.setAttribute("data-slot", "checklist-list");
      todo.before(list);
    }
    const li = doc.createElement("li");
    // The to-do's other attributes (a block color, its alignment) go with it, for pasting back here.
    for (const { name, value } of todo.attributes) if (name !== "data-node" && name !== "data-checked") li.setAttribute(name, value);
    li.append(checkboxInput(doc, todo.getAttribute("data-checked") === "true"), " ", ...(todo.querySelector("[data-slot=checklist-text]")?.childNodes ?? []));
    list.append(li);
    todo.remove();
  }
}

/**
 * A flat list's items as `<ul>` and `<ol>` lists, a to-do's box first in its item: one list for each
 * run of items in a row, a new one where the numbers start again. Lists of the schema's own (a
 * nested list, a toggle list) are left as they are, apart.
 */
function flatItemsAsLists(root: DocumentFragment | HTMLElement, doc: Document) {
  const made = new Set<Element>();
  for (const item of [...root.querySelectorAll("div.prosemirror-flat-list")]) {
    const kind = item.getAttribute("data-list-kind") ?? "bullet";
    // A plain item is no list: its blocks, which other apps read as they are and this editor nests again.
    if (kind === "plain") {
      const plain = doc.createElement("div");
      plain.setAttribute("data-list-kind", "plain");
      plain.append(...(item.querySelector(":scope > .list-content")?.childNodes ?? []));
      item.replaceWith(plain);
      continue;
    }
    const list = doc.createElement(kind === "ordered" ? "ol" : "ul");
    const li = doc.createElement("li");
    const order = item.getAttribute("data-list-order");
    // The list's start for other apps; the item's own number, for pasting back here.
    if (kind === "ordered" && order) {
      list.setAttribute("start", order);
      li.setAttribute("data-list-order", order);
    }
    // What the list and the checkbox don't say, for pasting back here: a toggle. A toggle's list is a
    // toggle list too, so a nested-list editor reads it as one.
    if (kind === "toggle") {
      li.setAttribute("data-list-kind", "toggle");
      list.setAttribute("data-node", "toggle_list");
    }
    if (kind === "task") li.append(checkboxInput(doc, item.hasAttribute("data-list-checked")));
    li.append(...(item.querySelector(":scope > .list-content")?.childNodes ?? []));
    list.append(li);
    item.replaceWith(list);
    made.add(list);
  }
  for (const list of made) {
    const before = list.previousElementSibling;
    if (!before || !made.has(before) || before.tagName !== list.tagName || list.hasAttribute("start")) continue;
    if (before.getAttribute("data-node") !== list.getAttribute("data-node")) continue;
    before.append(...list.childNodes);
    list.remove();
  }
}

/**
 * @internal Marks HTML as copied from an editor of these packages, whose paste takes it as it is. ProseMirror's
 * own `data-pm-slice` doesn't say so: every ProseMirror app's copies have it.
 */
export const COPIED_FROM = "data-copied-from";

/**
 * Copied HTML in the shapes other apps read: to-dos and a flat list's items as lists, a code block's
 * language as a `language-*` class, and tables with borders. It pastes back into this editor as it was.
 */
function portable(root: DocumentFragment | HTMLElement) {
  const doc = root.ownerDocument;
  if (!doc) return;
  todosAsList(root, doc);
  flatItemsAsLists(root, doc);
  // Last, on what is first once those have made their lists.
  root.firstElementChild?.setAttribute(COPIED_FROM, "editor-components");
  for (const pre of root.querySelectorAll("pre[data-language]")) {
    const code = pre.querySelector(":scope > code");
    if (code) code.className = `language-${pre.getAttribute("data-language")}`;
  }
  for (const table of root.querySelectorAll("table")) {
    table.setAttribute("border", "1");
    if (!table.style.borderCollapse) table.style.borderCollapse = "collapse";
  }
  for (const el of root.querySelectorAll("[contenteditable]")) el.removeAttribute("contenteditable");
}

/**
 * The serializer copying uses: the schema's own, or `colorSerializer`'s when `colors` is given, its
 * output made `portable`.
 */
function clipboardSerializer(schema: Schema, colors?: ColorResolver | { palette: Palette; scheme: "light" | "dark" }): DOMSerializer {
  const base = colors ? colorSerializer(schema, colors) : DOMSerializer.fromSchema(schema);
  return new (class extends DOMSerializer {
    override serializeFragment(...args: Parameters<DOMSerializer["serializeFragment"]>) {
      const out = base.serializeFragment(...args);
      portable(out);
      return out;
    }
  })(base.nodes, base.marks);
}

/** How copied plain text is written (`clipboard`'s `plainText`). */
export type PlainText = "blocks" | "lines";

/** Each line of `content` after the first in by `marker`'s width, the first after it. */
const marked = (marker: string, content: Fragment, skipped: Skipped) =>
  lines(content, skipped).map((line, i) => (i ? " ".repeat(marker.length) : marker) + line);

/** How many items an ordered list cut open at its start left out before the first one copied. */
type Skipped = Map<Node, number>;

/** A to-do's marker, as Markdown's task list writes it: `- [x] ` or `- [ ] `. */
const box = (checked: unknown) => (checked ? "- [x] " : "- [ ] ");

/**
 * The lines of `content`, a line per textblock: an item of a list, nested or flat, with its marker
 * (`- `, a to-do's `- [x] `, or its number and `. `), and the lines under it in by the marker's width.
 */
function lines(content: Fragment, skipped: Skipped, first = 1): string[] {
  const out: string[] = [];
  // The number of the next ordered item of a flat list, while a run of them goes on.
  let next = first;
  content.forEach((node) => {
    const flat = node.type.isInGroup("flatList") ? flatListAttrsOf(node) : null;
    const ordered = flat?.kind === "ordered";
    if (ordered) next = flat.order ?? next;
    if (node.type.name === "checklist_item") {
      const marker = box(checklistAttrsOf(node).checked);
      if (node.isTextblock) out.push(marker + node.textBetween(0, node.content.size, "\n", leafText));
      else out.push(...marked(marker, node.content, skipped));
    } else if (node.isTextblock || node.isLeaf) {
      out.push(node.textBetween(0, node.content.size, "\n", leafText));
    } else if (flat) {
      const marker = ordered ? `${next++}. ` : flat.kind === "task" ? box(flat.checked) : "- ";
      out.push(...marked(marker, node.content, skipped));
    } else if (node.firstChild?.type.name === "list_item") {
      const start = (node.type.name === "ordered_list" ? lists.orderedAttrsOf(node).order : 1) + (skipped.get(node) ?? 0);
      node.forEach((item, _, i) => {
        out.push(...marked(node.type.name === "ordered_list" ? `${start + i}. ` : "- ", item.content, skipped));
      });
    } else {
      out.push(...lines(node.content, skipped));
    }
    if (!ordered) next = 1;
  });
  return out;
}

/**
 * @internal Copied plain text, leaves as their `leafText`: the words, blocks a blank line apart, or, as
 * `"lines"`, a line per block, list items with their markers. Part of one block is its words alone.
 * `$from`, where the slice starts in the document, numbers part of an ordered list from the first
 * item copied.
 */
export function clipboardText(slice: Slice, as: PlainText = "blocks", $from?: ResolvedPos): string {
  if (as === "blocks") return slice.content.textBetween(0, slice.content.size, "\n\n", leafText);
  // The nodes the slice is cut open in, down its start, are the document's at `$from`.
  const skipped: Skipped = new Map();
  const base = $from ? $from.depth - slice.openStart : 0;
  // Part of one block is its words: a word copied from a list item has no marker. More than that is
  // read from the innermost node holding several blocks, whose markers they take.
  let inner = slice.content;
  let around = inner;
  let aroundDepth = base;
  let depth = 0;
  for (; depth < slice.openStart && inner.childCount === 1 && !inner.firstChild?.isTextblock; depth++) {
    const node = inner.firstChild;
    if (!node) break;
    if ($from && base + depth + 1 <= $from.depth) skipped.set(node, $from.index(base + depth + 1));
    if (node.childCount > 1) {
      around = inner;
      aroundDepth = base + depth;
    }
    inner = node.content;
  }
  const only = inner.childCount === 1 ? inner.firstChild : null;
  if (only?.isTextblock)
    // Cut open, it is part of the block, without the marker a to-do (a textblock itself) would take.
    return depth < slice.openStart ? only.textBetween(0, only.content.size, "\n", leafText) : lines(inner, skipped).join("\n");
  // A flat list's items cut open at its start count on from the ordered items before them.
  let next = 1;
  if ($from && aroundDepth <= $from.depth) {
    const parent = $from.node(aroundDepth);
    for (let i = 0; i < $from.index(aroundDepth); i++) {
      const node = parent.child(i);
      const flat = node.type.isInGroup("flatList") ? flatListAttrsOf(node) : null;
      next = flat?.kind === "ordered" ? (flat.order ?? next) + 1 : 1;
    }
  }
  return lines(around, skipped, next).join("\n");
}

const HEADING = ":is(h1, h2, h3, h4, h5, h6)";

/**
 * Headings as headings, and not bold: a paragraph with `role="heading"` (Word for the web) is one,
 * and a heading is bold by its own style, so bold over all of it (Google Docs and Word write it on
 * every run) isn't emphasis.
 */
function headings(doc: Document) {
  for (const p of doc.body.querySelectorAll('[role="heading"][aria-level]')) {
    const level = Math.min(6, Math.max(1, Number(p.getAttribute("aria-level")) || 1));
    const heading = doc.createElement(`h${level}`);
    heading.append(...p.childNodes);
    p.replaceWith(heading);
  }
  for (const el of doc.body.querySelectorAll<HTMLElement>(`${HEADING}, ${HEADING} [style]`)) el.style.removeProperty("font-weight");
  for (const heading of doc.body.querySelectorAll(HEADING)) {
    const walker = doc.createTreeWalker(heading, 4 /* NodeFilter.SHOW_TEXT */);
    let all = true;
    for (let text = walker.nextNode(); text && all; text = walker.nextNode())
      if (text.textContent?.trim() && !text.parentElement?.closest("b, strong")) all = false;
    if (all) for (const bold of heading.querySelectorAll("b, strong")) bold.replaceWith(...bold.childNodes);
  }
}

/** A link's underline and blue are how it is drawn, not marks of their own (Google Docs and Word write them out). */
function links(doc: Document) {
  for (const el of doc.body.querySelectorAll<HTMLElement>("a[href], a[href] [style]")) {
    for (const property of ["text-decoration", "text-decoration-line", "color"]) el.style.removeProperty(property);
  }
  for (const u of doc.body.querySelectorAll("a[href] u")) u.replaceWith(...u.childNodes);
}

/** `<details>` as a toggle list: its summary the item's first line, the rest folded under it. */
function details(doc: Document) {
  for (const el of [...doc.body.querySelectorAll("details")].reverse()) {
    const summary = el.querySelector(":scope > summary");
    const first = doc.createElement("p");
    if (summary) {
      first.append(...summary.childNodes);
      summary.remove();
    }
    const li = doc.createElement("li");
    li.append(first, ...el.childNodes);
    const list = doc.createElement("ul");
    list.setAttribute("data-node", "toggle_list");
    list.append(li);
    el.replaceWith(list);
  }
}

/** A list written straight inside a list (Google Docs nests them so) goes in the item before it. */
function listsInLists(doc: Document) {
  for (const list of doc.body.querySelectorAll(":is(ul, ol) > :is(ul, ol)")) {
    const previous = list.previousElementSibling;
    if (previous?.tagName === "LI") previous.append(list);
  }
}

/**
 * A to-do can't hold blocks, so to-dos nested under one (GitHub, Google Docs) follow it instead: its
 * list is split after it, and the lists it held go between.
 */
function nestedTasks(doc: Document) {
  for (const li of doc.body.querySelectorAll("li")) {
    const list = li.parentElement;
    const nested = [...li.children].filter((child) => /^(UL|OL)$/.test(child.tagName));
    if (!list || !nested.length || !isTaskItem(li)) continue;
    const rest = doc.createElement(list.tagName.toLowerCase());
    while (li.nextSibling) rest.append(li.nextSibling);
    list.after(...nested, ...(rest.children.length ? [rest] : []));
  }
}

/**
 * To-do items marked by a `data-type` and a `data-done` attribute (Linear's), as checkbox items: the
 * box first, then their lines out of the wrapper they are drawn in.
 */
function todoItems(doc: Document) {
  for (const li of doc.body.querySelectorAll("li[data-type=todo_item]")) {
    if (isTaskItem(li)) continue;
    for (const child of [...li.children]) {
      if (child.tagName === "DIV") child.replaceWith(...child.childNodes);
      else if (child.tagName === "SPAN" && !child.textContent) child.remove();
    }
    li.prepend(checkboxInput(doc, li.getAttribute("data-done") === "true"));
  }
}

/** How a table pasted into an editor without tables is written: a Markdown table, or a line per row, its cells a tab apart. */
export type TableText = "markdown" | "lines";

/**
 * Tables as text, for an editor without tables: a paragraph a row, as a Markdown table, its first
 * row the header, so it stays readable and a model reads it as one, or as tab-separated lines, as a
 * spreadsheet copies them. A cell's lines join with a space.
 */
function tablesAsText(doc: Document, as: TableText) {
  for (const table of doc.body.querySelectorAll("table")) {
    // A cell's blocks and line breaks a space apart, not run together.
    for (const block of table.querySelectorAll(":is(td, th) :is(p, div, li, br)")) block.after(" ");
    const rows = [...table.querySelectorAll("tr")].map((row) =>
      [...row.querySelectorAll(":scope > :is(td, th)")].map((cell) => {
        const text = (cell.textContent ?? "").trim().replace(/\s+/g, " ");
        return as === "markdown" ? text.replaceAll("|", "\\|") : text;
      }),
    );
    const width = Math.max(0, ...rows.map((cells) => cells.length));
    if (!width) {
      table.remove();
      continue;
    }
    const line = (cells: string[]) => {
      const p = doc.createElement("p");
      // Its spaces and tabs kept, as ProseMirror reads text marked `pre`.
      p.style.whiteSpace = "pre-wrap";
      const all = Array.from({ length: width }, (_, i) => cells[i] ?? "");
      p.textContent = as === "markdown" ? `| ${all.join(" | ")} |` : all.join("\t");
      return p;
    };
    const [head = [], ...body] = rows;
    table.replaceWith(...(as === "markdown" ? [line(head), line(Array(width).fill("---"))] : [line(head)]), ...body.map(line));
  }
}

/** Options for `normalizePastedHTML`. */
interface NormalizeOptions {
  /** The editor's lists: to-dos nest in flat lists, and follow one another in nested ones. */
  lists?: "nested" | "flat" | undefined;
  /** Whether the editor has tables. Without, a table comes in as text, a paragraph a row, as `tableText` says. Default true. */
  tables?: boolean | undefined;
  /** How a table comes in without tables: a Markdown table (the default) or tab-separated lines. */
  tableText?: TableText | undefined;
}

/**
 * @internal Pasted HTML as this editor's parse rules read it best: Word's, Google Docs' and Notion's own markup
 * made plain, monospace paragraphs as code, links without the underline and blue they're drawn with,
 * `<details>` as toggles, to-dos from elsewhere as checkbox items, and, for nested lists, to-dos out
 * of one another. The rules on each node and mark read the rest; styles they don't read are ignored.
 * HTML copied from this editor is left as it is, but for its tables in an editor without them, which
 * come in as text, as any other's do. It is read in `ownerDocument`'s window, the editor's.
 */
export function normalizePastedHTML(
  html: string,
  ownerDocument: Document,
  { lists = "nested", tables = true, tableText = "markdown" }: NormalizeOptions = {},
): string {
  const Parser = ownerDocument.defaultView?.DOMParser;
  if (!Parser) return html;
  const doc = new Parser().parseFromString(html, "text/html");
  const asText = !tables && !!doc.querySelector("table");
  if (doc.querySelector(`[${COPIED_FROM}]`)) {
    if (!asText) return html;
  } else {
    cleanWord(doc);
    cleanGoogleDocs(doc);
    cleanNotionHTML(doc);
    monospaceCode(doc);
    headings(doc);
    links(doc);
    details(doc);
    todoItems(doc);
    listsInLists(doc);
    if (lists === "nested") nestedTasks(doc);
  }
  if (asText) tablesAsText(doc, tableText);
  return doc.body.innerHTML;
}

export type {
  PasteSource,
  PasteSources,
  PastedBlock,
  PastedBlockParser,
  PastedBlockContext,
  PastedInlineParser,
  PasteSourceParsers,
  PasteSourceReader,
} from "./pasted-blocks";

/** Slices ProseMirror read from a paste's plain text (⌘⇧V pastes it so), which a source's blocks stay out of. */
const plainPastes = new WeakSet<Slice>();
/** A source's blocks handed back to the view as HTML, which comes back through `handlePaste` with the same event. */
const pasting = new WeakSet<Event>();

/** Which lists a schema has: flat ones when it has a node of prosemirror-flat-list's group. */
const listsOf = (schema: Schema) => (Object.values(schema.nodes).some((type) => type.isInGroup("flatList")) ? "flat" : "nested");

/**
 * Pasted blocks keep their kind: only a plain paragraph opens into the line it lands in. A heading,
 * a list or a quote first in what was pasted starts a block of its own after the line's text, as
 * Notion's paste does, rather than giving its words to that line. Part of one block (words copied
 * from a heading) is still just its words.
 */
function keepPastedBlocks(slice: Slice, schema: Schema): Slice {
  const { content, openStart, openEnd } = slice;
  if (!openStart || (openStart === 1 && content.firstChild?.type === schema.nodes.paragraph)) return slice;
  // Part of one block: a chain of only children, open at both ends, down to a textblock.
  let inside = content;
  for (let depth = 0; depth < Math.min(openStart, openEnd) && inside.childCount === 1; depth++) {
    const only = inside.firstChild;
    if (!only || only.isTextblock) return slice;
    inside = only.content;
  }
  return new Slice(closeStart(content, openStart), 0, openEnd);
}

/**
 * `content` closed at its start `depth` levels down: each node on its left edge, which may have been
 * cut through (a list whose first item was left behind, a toggle heading without its heading), gets
 * what its type needs before the rest, so the slice stays valid once it's no longer open.
 */
function closeStart(content: Fragment, depth: number): Fragment {
  const first = content.firstChild;
  if (!first || depth === 0) return content;
  const inner = closeStart(first.content, depth - 1);
  const filled = first.type.contentMatch.fillBefore(inner, true) ?? Fragment.empty;
  return content.replaceChild(0, first.copy(filled.append(inner)));
}

/** Options for `clipboard`. */
export interface ClipboardOptions {
  /**
   * How copied HTML writes colors, for apps that don't have your palette's CSS: a resolver, or a
   * palette and the scheme to write (`{ palette, scheme: "light" }`), as `colorSerializer` takes them.
   * Default: as the editor draws them, which is `var(--editor-color-…)` for a palette's names.
   */
  colors?: ColorResolver | { palette: Palette; scheme: "light" | "dark" } | undefined;
  /**
   * Copied plain text: `"blocks"`, the words, blocks a blank line apart (the default), or `"lines"`,
   * a line per block and list items with their markers (`- `, `1. `), as a message box has its text.
   */
  plainText?: PlainText | undefined;
  /**
   * How a table pasted into an editor without tables comes in: `"markdown"`, a Markdown table (the
   * default), or `"lines"`, a line per row, its cells a tab apart, as a spreadsheet copies one.
   */
  tableText?: TableText | undefined;
}

// Each part is made once for each set of options, so the feature added twice adds the same parts.

/** Copied plain text, at the lowest priority, so any other extension's (Markdown's `markdownCopy`, math's) is used instead. */
const textOut = sameFor(
  (plainText: PlainText): Extension =>
    Prec.lowest(
      plugins.of(() => new Plugin({ props: { clipboardTextSerializer: (slice, view) => clipboardText(slice, plainText, view.state.selection.$from) } })),
    ),
);
/** Pasted HTML read as blocks, and copied blocks written as HTML. */
const htmlIn = sameFor(
  (colors: ClipboardOptions["colors"], tableText: TableText): Extension =>
    plugins.of(
      ({ schema }) =>
        new Plugin({
          props: {
            transformPasted: (slice, view) => keepPastedBlocks(slice, view.state.schema),
            transformPastedHTML: (html, view) =>
              normalizePastedHTML(html, view.dom.ownerDocument, { lists: listsOf(view.state.schema), tables: !!view.state.schema.nodes.table, tableText }),
            clipboardSerializer: clipboardSerializer(schema, colors),
            handlePaste(view, event, slice) {
              const data = event.clipboardData;
              if (!data || plainPastes.has(slice) || pasting.has(event) || isInCode(view.state.selection.$from)) return false;
              const html = sourceHTML(view.state, data, view.dom.ownerDocument);
              if (!html) return false;
              pasting.add(event);
              return view.pasteHTML(html, event);
            },
          },
        }),
    ),
);
/** Plain pastes marked, last of the paste's transforms, so the slice marked is the one `handlePaste` is given. */
const plain = Prec.lowest(
  plugins.of(
    new Plugin({
      props: {
        transformPasted(slice, _view, plain) {
          if (plain) plainPastes.add(slice);
          return slice;
        },
      },
    }),
  ),
);

/**
 * Copy and paste with Word, Google Docs and other editors' HTML, keeping their lists, marks, to-dos,
 * toggles, callouts, code and tables (as text, a Markdown table or tab-separated lines, in an editor
 * without tables); pasted colors go through `colors`. An editor's own clipboard format for blocks is
 * read first by a `clipboard.sourceReaders` entry, the block-JSON format by `blockJSON` from `./clipboard/block-json`.
 */
export function clipboard({ colors, plainText = "blocks", tableText = "markdown" }: ClipboardOptions = {}) {
  return union(htmlIn(colors, tableText), textOut(plainText), plain);
}

/** The clipboard's blocks as HTML, read by the first source whose data is on it and reads. */
function sourceHTML(state: EditorState, data: DataTransfer, doc: Document): string | null {
  for (const reader of facetValue(state, pasteSourceReaders)) {
    const text = data.getData(reader.type);
    const html = text ? reader.toHTML(text, doc, state) : null;
    if (html) return html;
  }
  return null;
}

/** The readers of other editors' own clipboard formats for blocks, each its source's: `blockJSON` reads the block-JSON format. */
clipboard.sourceReaders = pasteSourceReaders;

/** Parsers of a source's blocks, each of one kind, ahead of the source's own. */
clipboard.blockParsers = pastedBlockParsers;

/** Parsers of a source's inline content, each of one kind, ahead of the source's own. */
clipboard.inlineParsers = pastedInlineParsers;

/** A source's parsers in `state`: those given to `clipboard.blockParsers` and `inlineParsers`, then its own. */
clipboard.parsersOf = parsersOf;
