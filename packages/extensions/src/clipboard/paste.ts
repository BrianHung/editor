import { monospaceCode } from "./code";
import { cleanGoogleDocs } from "./google-docs";
import { cleanNotionHTML } from "./notion";
import { cleanWord } from "./word";
import { isTaskItem } from "../utils/task";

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
    const box = doc.createElement("input");
    box.type = "checkbox";
    if (li.getAttribute("data-done") === "true") box.setAttribute("checked", "");
    li.prepend(box);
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
      p.textContent = as === "markdown" ? `| ${all.join(" | ")} |` : cells.join("\t");
      return p;
    };
    const [head = [], ...body] = rows;
    table.replaceWith(...(as === "markdown" ? [line(head), line(Array(width).fill("---"))] : [line(head)]), ...body.map(line));
  }
}

/** Options for `normalizePastedHTML`. */
export interface NormalizeOptions {
  /** The editor's lists: to-dos nest in flat lists, and follow one another in nested ones. */
  lists?: "nested" | "flat";
  /** Whether the editor has tables. Without, a table comes in as text, a paragraph a row, as `tableText` says. Default true. */
  tables?: boolean;
  /** How a table comes in without tables: a Markdown table (the default) or tab-separated lines. */
  tableText?: TableText;
}

/**
 * Pasted HTML as this editor's parse rules read it best: Word's, Google Docs' and Notion's own markup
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
  if (doc.querySelector("[data-pm-slice]")) {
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
