import { definePlugin } from "@editor-components/core";
import { DOMParser as ProseMirrorDOMParser, Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";

/** Options for `defineMarkdownPaste`. */
export interface MarkdownPasteOptions {
  /**
   * Markdown to HTML, synchronously: `(md) => marked.parse(md, { async: false })`. GitHub's flavor
   * gives tables, task lists and strikethrough. The HTML is read in an inert document, and only what
   * the schema knows is kept.
   */
  toHTML: (markdown: string) => string;
  /** Whether pasted text is Markdown. Default: a line starts like a block (`# `, `- `, `1. `, `> `, a fence, a table row) or the text has inline markup. */
  test?: (text: string) => boolean;
}

const BLOCK = /^ {0,3}(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s|>\s?|```|~~~|\|.*\|\s*$|([-*_])(\s*\2){2,}\s*$)/m;
const INLINE = /\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/;

/** Whether text reads as Markdown: a block's marker at the start of a line, or inline markup. */
export const looksLikeMarkdown = (text: string): boolean => BLOCK.test(text) || INLINE.test(text);

/** GitHub's task list items (`- [ ] a`, an item starting with a checkbox) as to-dos, when the schema has them. */
function taskLists(body: HTMLElement) {
  for (const item of body.querySelectorAll("li")) {
    const box = item.querySelector(":scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox]");
    if (!box) continue;
    const todo = body.ownerDocument.createElement("div");
    todo.setAttribute("data-checklist", "");
    todo.setAttribute("data-checked", String((box as HTMLInputElement).checked));
    const text = body.ownerDocument.createElement("div");
    text.setAttribute("data-checklist-text", "");
    box.remove();
    const line = item.querySelector(":scope > p") ?? item;
    text.append(...[...line.childNodes].filter((n) => !(n instanceof HTMLElement && /^(UL|OL)$/.test(n.tagName))));
    todo.append(text);
    const list = item.parentElement;
    // A to-do is a block of its own: it goes before its list, which keeps any other items.
    list?.before(todo);
    item.remove();
    if (list && !list.children.length) list.remove();
  }
}

/**
 * Pasted Markdown becomes blocks: headings, lists, to-dos, quotes, code with its language, tables,
 * dividers, links and marks, as far as the schema has them. Only plain text is read as Markdown (a
 * page's HTML is pasted as it is), not in code, and not when pasted as plain text (⌘⇧V).
 */
export function defineMarkdownPaste({ toHTML, test = looksLikeMarkdown }: MarkdownPasteOptions) {
  return definePlugin(
    ({ schema }) =>
      new Plugin({
        props: {
          clipboardTextParser(text, $context, plain) {
            if (plain || $context.parent.type.spec.code || !test(text)) return undefined as unknown as Slice;
            const doc = new DOMParser().parseFromString(toHTML(text), "text/html");
            if (schema.nodes.checklist_item) taskLists(doc.body);
            const slice = ProseMirrorDOMParser.fromSchema(schema).parseSlice(doc.body, { context: $context });
            // Open, so a single line of text joins the line it lands in, as pasted HTML does.
            return Slice.maxOpen(slice.content, true);
          },
        },
      }),
  );
}
