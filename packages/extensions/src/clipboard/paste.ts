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
    list.setAttribute("data-toggle-list", "");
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
 * Pasted HTML as this editor's parse rules read it best: Word's, Google Docs' and Notion's own markup
 * made plain, monospace paragraphs as code, links without the underline and blue they're drawn with, `<details>` as toggles, and to-dos out of one another. The rules on each node and mark
 * read the rest; styles they don't read are ignored. HTML copied from this editor is left as it is.
 */
export function normalizePastedHTML(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (doc.querySelector("[data-pm-slice]")) return html;
  cleanWord(doc);
  cleanGoogleDocs(doc);
  cleanNotionHTML(doc);
  monospaceCode(doc);
  headings(doc);
  links(doc);
  details(doc);
  listsInLists(doc);
  nestedTasks(doc);
  return doc.body.innerHTML;
}
