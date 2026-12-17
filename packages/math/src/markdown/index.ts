import { markdownRules, htmlElement, type MarkdownItPlugin } from "@editor-components/markdown";
import { tex } from "@mdit/plugin-tex";

/** `<span data-node="math_inline">`, the equation's HTML, read as the equation. */
const element = htmlElement("html_math_inline", (tag, attrs) => tag === "span" && attrs["data-node"] === "math_inline", { atom: true });

/** ```` ```math ```` reads as a block equation, as GitHub shows it. */
const mathFence: MarkdownItPlugin = (md) => {
  md.core.ruler.push("math_fence", (state) => {
    for (const token of state.tokens) if (token.type === "fence" && token.info.trim() === "math") token.type = "math_block";
  });
};

/** Backslashes right before `end` in `src`. */
function backslashesBefore(src: string, end: number): number {
  let count = 0;
  while (src.charCodeAt(end - count - 1) === 0x5c) count++;
  return count;
}

/**
 * `$…$` in a line, as pandoc reads it: no space after the opening `$`, none before the closing one
 * and no digit after it (`$5 and $6`, `$5-$10` stay text), and a `\$` inside is the TeX's own. In
 * place of @mdit/plugin-tex's rule, which wants no letter or digit outside the dollars either, so an
 * equation against a word (`US$x$`) couldn't be written with them.
 */
const inlineDollars: MarkdownItPlugin = (md) => {
  const { isWhiteSpace } = md.utils;
  const isDigit = (code: number) => code >= 0x30 && code <= 0x39;
  md.inline.ruler.at("math_inline_dollar", (state, silent) => {
    const { src, pos, posMax } = state;
    const first = src.charCodeAt(pos + 1);
    if (src.charCodeAt(pos) !== 0x24 || pos + 1 >= posMax || first === 0x24 || isWhiteSpace(first)) return false;
    for (let end = src.indexOf("$", pos + 2); end !== -1 && end < posMax; end = src.indexOf("$", end + 1)) {
      if (backslashesBefore(src, end) % 2 || isWhiteSpace(src.charCodeAt(end - 1)) || isDigit(src.charCodeAt(end + 1))) continue;
      if (!silent) {
        const token = state.push("math_inline", "math", 0);
        token.markup = "$";
        token.content = src.slice(pos + 1, end);
      }
      state.pos = end + 1;
      return true;
    }
    return false;
  });
};

/**
 * TeX as `$…$` keeps it, on one line: a line break as a space, which TeX reads it as; each `$` not
 * already escaped escaped, and a backslash ending it doubled, so neither closes it early or late; and
 * trimmed, as a closing `$` can't have a space before it.
 */
const texInLine = (tex: string) =>
  tex
    .replace(/[ \t]*\r?\n[ \t]*/g, " ")
    .trim()
    .replace(/(?<!\\)((?:\\\\)*)\$/g, (_, backslashes: string) => `${backslashes}\\$`)
    .replace(/(?<!\\)\\(?:\\\\)*$/, (end) => `${end}\\`);

/**
 * Equations as TeX between dollars, as GitHub writes them: `$x^2$` in a line (`texInLine`), and `$$`
 * on the lines above and below one on its own. A `$` in text is escaped (`\$`), so it isn't read back
 * as math, and a digit right after an equation is a reference (`$x$&#50;`). A block with a line
 * ending in `$$` is a ```` ```math ```` fence.
 */
export const defineMathMarkdown = () =>
  markdownRules.of({
    nodes: {
      math_inline: (state, node) => {
        // An empty equation has nothing to write: `$$` would read back as text.
        const tex = texInLine(node.textContent);
        if (tex) state.text(`$${tex}$`, false);
      },
      // The fences with `write` and the source with `text`, as prosemirror-markdown's `code_block`:
      // inside a quote or a list, each line of the source gets the quote's `> ` or the item's indent.
      math_block: (state, node) => {
        const source = node.textContent.trim();
        const fence = /\$\$[ \t]*$/m.test(source) ? "`".repeat(Math.max(3, ...[...source.matchAll(/`{3,}/g)].map((m) => m[0].length + 1))) : null;
        state.write(fence ? `${fence}math\n` : "$$\n");
        state.text(source, false);
        state.write("\n");
        state.write(fence ?? "$$");
        state.closeBlock(node);
      },
    },
    tokens: {
      // The TeX is the node's text: open the node, add the token's content, close it.
      math_inline: { block: "math_inline", noCloseToken: true },
      html_math_inline: { block: "math_inline", noCloseToken: true },
      math_block: { block: "math_block", noCloseToken: true },
    },
    plugins: [(md) => md.use(tex, { render: (content) => content }), inlineDollars, element, mathFence],
    escape: /\$/,
    escapeAfter: { math_inline: /\d/ },
  });
