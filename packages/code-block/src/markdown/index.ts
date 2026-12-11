import { defineMarkdown, formatAttrs, parseAttrs, type Token } from "@editor-components/markdown";
import { normalizeLanguage } from "@editor-components/code-block";

/** A fence longer than any run of backticks in the code, so the code can hold one. */
const fenceFor = (code: string) => "`".repeat(Math.max(3, ...[...code.matchAll(/`{3,}/g)].map((m) => m[0].length + 1)));

/** A fenced block's language and attributes from its info string: `ts {wrap caption="…"}`. */
function infoAttrs(token: Token) {
  const info = token.info.trim();
  const attrs = parseAttrs(info);
  return {
    language: normalizeLanguage(/^[^\s{]*/.exec(info)?.[0] ?? ""),
    wrap: "wrap" in attrs,
    caption: attrs.caption ?? null,
    // Mermaid's (@editor-components/mermaid): whether the diagram shows its code, its picture or both.
    preview: attrs.preview ?? null,
  };
}

/**
 * Code blocks as fenced code with their language, ```` ```ts ````, so GitHub highlights them, and
 * a Mermaid block as ```` ```mermaid ````. What else a block keeps goes after the language, where
 * renderers ignore it: `{wrap caption="…" preview="code"}`. Indented code reads as a block with
 * no language.
 */
export const defineCodeBlockMarkdown = () =>
  defineMarkdown({
    nodes: {
      code_block: (state, node) => {
        const code = node.textContent;
        const fence = fenceFor(code);
        const { language, wrap, caption, preview } = node.attrs;
        const attrs = formatAttrs({ wrap, caption, preview });
        state.write(`${fence}${[language, attrs].filter(Boolean).join(" ")}\n`);
        state.text(code, false);
        state.ensureNewLine();
        state.write(fence);
        state.closeBlock(node);
      },
    },
    tokens: {
      fence: { block: "code_block", getAttrs: infoAttrs, noCloseToken: true },
      code_block: { block: "code_block", noCloseToken: true },
    },
  });
