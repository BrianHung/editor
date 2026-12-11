import { definePlugin } from "@editor-components/core";
import { Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { contentRead, markdownOf } from "./markdown";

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
  return definePlugin(
    new Plugin({
      props: {
        clipboardTextParser(text, $context, plain, view) {
          if (plain || $context.parent.type.spec.code || !test(text)) return passOn;
          // Open, so a single line of text joins the line it lands in, as pasted HTML does; a title
          // the schema adds to every document isn't part of what was pasted.
          return Slice.maxOpen(contentRead(markdownOf(view.state).parse(text)), true);
        },
      },
    }),
  );
}

/**
 * What is copied goes on the clipboard's plain text as Markdown, written by the editor's Markdown
 * (`markdownOf`), so it pastes into a Markdown file, a chat or a model with its formatting. The HTML
 * on the clipboard is unchanged. Opt-in: without it, plain text is the text alone.
 */
export function defineMarkdownCopy() {
  return definePlugin(
    new Plugin({
      props: {
        clipboardTextSerializer(slice, view) {
          const markdown = markdownOf(view.state);
          return markdown.serialize(markdown.schema.topNodeType.create(null, slice.content)).replace(/\n$/, "");
        },
      },
    }),
  );
}
