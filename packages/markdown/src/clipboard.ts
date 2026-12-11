import { definePlugin } from "@editor-components/core";
import { type Node, Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { contentRead, Markdown } from "./markdown";
import { markdownRules } from "./rules";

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
 * Pasted Markdown becomes blocks, read by the editor's Markdown (`markdownOf`). Only plain text is read
 * as Markdown (a page's HTML is pasted as it is), not in code, and not when pasted as plain text (⌘⇧V).
 */
export function defineMarkdownPaste({ test = looksLikeMarkdown }: MarkdownPasteOptions = {}) {
  return definePlugin((ctx) => {
    const markdown = new Markdown(ctx.schema, ctx.facet(markdownRules));
    return new Plugin({
      props: {
        clipboardTextParser(text, $context, plain) {
          if (plain || $context.parent.type.spec.code || !test(text)) return passOn;
          // Open, so a single line of text joins the line it lands in, as pasted HTML does; a title
          // the schema adds to every document isn't part of what was pasted.
          return Slice.maxOpen(contentRead(markdown.parse(text)), true);
        },
      },
    });
  });
}

/** The copied slice as Markdown, or null when its nodes don't make a document. */
function sliceMarkdown(slice: Slice, markdown: Markdown): string | null {
  try {
    const doc = markdown.schema.topNodeType.create(null, slice.content);
    return markdown.serialize(doc).replace(/\n$/, "");
  } catch {
    return null;
  }
}

/**
 * What is copied goes on the clipboard's plain text as Markdown, written by the editor's Markdown
 * (`markdownOf`), so it pastes into a Markdown file, a chat or a model with its formatting. The HTML
 * on the clipboard is unchanged. Opt-in: without it, plain text is the text alone.
 */
export function defineMarkdownCopy() {
  return definePlugin((ctx) => {
    const markdown = new Markdown(ctx.schema, ctx.facet(markdownRules));
    return new Plugin({
      props: {
        clipboardTextSerializer: (slice) => sliceMarkdown(slice, markdown) ?? slice.content.textBetween(0, slice.content.size, "\n\n"),
      },
    });
  });
}
