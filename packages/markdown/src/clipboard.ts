import { definePlugin } from "@editor-components/core";
import { type Node, Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { fromMarkdown, toMarkdown } from "./markdown";

/** Options for `defineMarkdownPaste`. */
export interface MarkdownPasteOptions {
  /** Whether pasted text is Markdown. Default `looksLikeMarkdown`. */
  test?: (text: string) => boolean;
}

const BLOCK = /^ {0,3}(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s|>\s?|```|~~~|:::|\$\$|\|.*\|\s*$|([-*_])(\s*\2){2,}\s*$)/m;
const INLINE = /\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/;

/** Whether text reads as Markdown: a block's marker at the start of a line, or inline markup. */
export const looksLikeMarkdown = (text: string): boolean => BLOCK.test(text) || INLINE.test(text);

// ProseMirror tries the next parser, then its own, when one returns nothing, though the prop's type says a Slice.
const passOn = undefined as unknown as Slice;

/**
 * Pasted Markdown becomes blocks, read by the same rules as `fromMarkdown`. Only plain text is read
 * as Markdown (a page's HTML is pasted as it is), not in code, and not when pasted as plain text (⌘⇧V).
 */
export function defineMarkdownPaste({ test = looksLikeMarkdown }: MarkdownPasteOptions = {}) {
  return definePlugin(
    ({ schema }) =>
      new Plugin({
        props: {
          clipboardTextParser(text, $context, plain) {
            if (plain || $context.parent.type.spec.code || !test(text)) return passOn;
            const doc = fromMarkdown(text, schema);
            // A title the schema adds to every document isn't part of what was pasted.
            const content = doc.firstChild?.type.name === "title" && !doc.firstChild.content.size ? doc.content.cut(doc.firstChild.nodeSize) : doc.content;
            // Open, so a single line of text joins the line it lands in, as pasted HTML does.
            return Slice.maxOpen(content, true);
          },
        },
      }),
  );
}

/** The copied slice as Markdown, or null when its nodes don't make a document. */
function sliceMarkdown(slice: Slice, top: Node["type"]): string | null {
  try {
    const doc = top.create(null, slice.content);
    return toMarkdown(doc).replace(/\n$/, "");
  } catch {
    return null;
  }
}

/**
 * What is copied goes on the clipboard's plain text as Markdown, written by the same rules as
 * `toMarkdown`, so it pastes into a Markdown file, a chat or a model with its formatting. The HTML
 * on the clipboard is unchanged. Opt-in: without it, plain text is the text alone.
 */
export function defineMarkdownCopy() {
  return definePlugin(
    ({ schema }) =>
      new Plugin({
        props: {
          clipboardTextSerializer: (slice) => sliceMarkdown(slice, schema.topNodeType) ?? slice.content.textBetween(0, slice.content.size, "\n\n"),
        },
      }),
  );
}
