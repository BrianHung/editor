// Code blocks as fenced code: written and read as Markdown, and made by typing a fence.
import { type Command, isInCode } from "@editor-components/core";
import type { Attrs, Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { normalizeCodeLanguage } from "./languages";
import { formatAttrs, type MarkdownItPlugin, type MarkdownSerializerState, markdownRule, parseAttrs, type Token } from "@editor-components/markdown/rules";
import { codeBlockAttrsOf } from "./node";
import type { CodeBlockOptions } from "./code-block";

/** A fence longer than any run of backticks in the code, so the code can hold one. */
export const fenceFor = (code: string) => "`".repeat(Math.max(3, ...[...code.matchAll(/`{3,}/g)].map((m) => m[0].length + 1)));

/** A fenced block's language and attributes from its info string: `ts {wrap preview="code"}`. */
export function infoAttrs(token: Token) {
  const info = token.info.trim();
  const attrs = parseAttrs(info);
  return {
    language: normalizeCodeLanguage(/^[^\s{]*/.exec(info)?.[0] ?? ""),
    wrap: "wrap" in attrs,
    // Mermaid's (@editor-components/mermaid): whether the diagram shows its code, its picture or both.
    preview: attrs.preview ?? null,
  };
}

/** Write a code block as a fence, with its caption (when it is in a figure) among its attributes. */
export function writeFence(state: MarkdownSerializerState, node: Node, caption: string | null, closing: Node) {
  const code = node.textContent;
  const fence = fenceFor(code);
  const { language, wrap } = codeBlockAttrsOf(node);
  const attrs = formatAttrs({ wrap, caption, preview: node.attrs.preview ?? null });
  const info = [language, attrs].filter(Boolean).join(" ");
  // A bare ```math is GitHub's equation, and reads as one where equations are: code in that language
  // says it is code with an empty attribute list.
  state.write(`${fence}${info === "math" ? "math {}" : info}\n`);
  state.text(code, false);
  // A newline before the closing fence, as prosemirror-markdown's `code_block`: the parser drops one,
  // so code ending in a newline keeps it.
  state.write("\n");
  state.write(fence);
  state.closeBlock(closing);
}

/**
 * A fence with a caption among its attributes reads as a figure: the fence, then the caption as
 * plain text, in `code_figure` and `code_caption` tokens.
 */
export const captionedFences: MarkdownItPlugin = (md) => {
  md.core.ruler.push("code_figure", (state) => {
    const { tokens } = state;
    for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
      if (token.type !== "fence") continue;
      const caption = parseAttrs(token.info.trim()).caption;
      if (caption === undefined) continue;
      const text = new state.Token("text", "", 0);
      text.content = caption;
      const inline = new state.Token("inline", "", 0);
      inline.content = caption;
      inline.children = caption ? [text] : [];
      const wrap = [new state.Token("code_figure_open", "figure", 1), token, new state.Token("code_caption_open", "figcaption", 1), inline];
      tokens.splice(i, 1, ...wrap, new state.Token("code_caption_close", "figcaption", -1), new state.Token("code_figure_close", "figure", -1));
      i += wrap.length + 1;
    }
  });
};

/**
 * Code blocks as fenced code with their language, ```` ```ts ````, so GitHub highlights them, and
 * a Mermaid block as ```` ```mermaid ````. What else a block keeps goes after the language, where
 * renderers ignore it: `{wrap caption="…" preview="code"}`. Code in the language `math` is
 * ```` ```math {} ````, since a bare ```` ```math ```` is an equation. A fence with a caption reads as a
 * `code_figure`, the code and its `code_caption`. Indented code reads as a block with no language.
 * With `captions: false`, as `codeBlock({ captions: false })` has it, a fence's caption is dropped.
 */
export const codeBlockMarkdown = ({ captions = true }: CodeBlockOptions = {}) =>
  markdownRule.of({
    plugins: captions ? [captionedFences] : [],
    nodes: {
      code_block: (state, node) => writeFence(state, node, null, node),
      code_figure: (state, node) => {
        const code = node.firstChild;
        if (code) writeFence(state, code, node.lastChild?.textContent ?? "", node);
      },
      // Alone, as a slice copied from inside one: its words.
      code_caption: (state, node) => {
        state.text(node.textContent);
        state.closeBlock(node);
      },
    },
    tokens: {
      fence: { block: "code_block", getAttrs: infoAttrs, noCloseToken: true },
      code_block: { block: "code_block", noCloseToken: true },
      code_figure: { block: "code_figure" },
      code_caption: { block: "code_caption" },
    },
  });

/**
 * The fence from `start` to `end` goes, and its line becomes a code block. It stays the same block:
 * attributes both types have (a block id, say) are kept, so making it code never makes a new block.
 * With `lineAfter`, a block that ends what holds it gets an empty paragraph after it.
 */
export function fenceToCode(state: EditorState, start: number, end: number, attrs: Attrs, lineAfter = false): Transaction | null {
  const type = state.schema.nodes.code_block;
  const $start = state.doc.resolve(start);
  if (!type || isInCode($start) || !$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) return null;
  const kept = Object.fromEntries(Object.entries($start.parent.attrs).filter(([name]) => name in (type.spec.attrs ?? {})));
  const tr = state.tr.delete(start, end).setBlockType(start, start, type, { ...kept, ...attrs });
  const $code = tr.doc.resolve(start);
  const paragraph = state.schema.nodes.paragraph;
  const last = $code.indexAfter(-1) === $code.node(-1).childCount;
  if (lineAfter && last && paragraph && $code.node(-1).canReplaceWith($code.indexAfter(-1), $code.indexAfter(-1), paragraph)) {
    tr.insert($code.after(), paragraph.create());
  }
  return tr;
}

/** Enter at the end of a line of ```` ```lang ```` makes it a code block in that language. */
export const fenceOnEnter =
  (language: (named: string) => string, lineAfter: boolean): Command =>
  (state, dispatch) => {
    const { $from, empty } = state.selection;
    const match = empty && $from.parentOffset === $from.parent.content.size ? /^```([\w+#.-]*)$/.exec($from.parent.textContent) : null;
    const tr = match && fenceToCode(state, $from.start(), $from.pos, { language: language(match[1] ?? "") }, lineAfter);
    if (!tr) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };
