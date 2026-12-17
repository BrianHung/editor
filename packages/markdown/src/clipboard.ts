import { facetValue, plugins } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import { Fragment, type Node, type Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { markdownOf, markdownSlice } from "./markdown";
import { markdownRules } from "./rules";

/** Options for `markdownPaste`. */
export interface MarkdownPasteOptions {
  /** Whether pasted text is Markdown. Default `looksLikeMarkdown`. */
  test?: ((text: string) => boolean) | undefined;
}

const BLOCK = /^ {0,3}(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s|>\s?|```|~~~|:::|\$\$|\|.*\|\s*$|([-*_])(\s*\2){2,}\s*$)/m;
const INLINE = /\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/;

/** Whether text reads as Markdown: a block's marker at the start of a line, or inline markup. */
export const looksLikeMarkdown = (text: string): boolean => BLOCK.test(text) || INLINE.test(text);

// ProseMirror tries the next parser, then its own, when one returns nothing, though the prop's type says a Slice.
const passOn = undefined as unknown as Slice;

/** Pasted plain text that reads as Markdown, read into blocks by the editor's Markdown. */
export function markdownPaste({ test = looksLikeMarkdown }: MarkdownPasteOptions = {}) {
  return plugins.of(
    new Plugin({
      props: {
        clipboardTextParser(text, $context, plain, view) {
          if (plain || isInCode($context) || !facetValue(view.state, markdownRules).length || !test(text)) return passOn;
          // Open, so a single line of text joins the line it lands in, as pasted HTML does; a title
          // the schema adds to every document isn't part of what was pasted.
          return markdownSlice(view.state, text);
        },
      },
    }),
  );
}

/** The one textblock `slice` holds part of, open at both ends, or null. */
function partOfOne(slice: Slice): Node | null {
  let { content } = slice;
  for (let depth = 0; depth < Math.min(slice.openStart, slice.openEnd); depth++) {
    const only = content.childCount === 1 ? content.firstChild : null;
    if (!only || only.isTextblock) return only;
    content = only.content;
  }
  return null;
}

/**
 * Copied content on the clipboard's plain text as Markdown, written by the editor's Markdown. Part
 * of one block is its words with their marks, or a code block's or an equation's text, without the
 * block's syntax (`## `, a fence).
 */
export function markdownCopy() {
  return plugins.of(
    new Plugin({
      props: {
        clipboardTextSerializer(slice, view) {
          // An empty string leaves the text to ProseMirror.
          if (!facetValue(view.state, markdownRules).length) return "";
          const markdown = markdownOf(view.state);
          const { schema } = markdown;
          const part = partOfOne(slice);
          let content = slice.content;
          if (part?.type.spec.code) return part.textContent;
          // Its words with their marks, as a paragraph's.
          if (part && schema.nodes.paragraph?.validContent(part.content)) content = Fragment.from(schema.nodes.paragraph.create(null, part.content));
          return markdown.serialize(schema.topNodeType.create(null, content)).replace(/\n$/, "");
        },
      },
    }),
  );
}
