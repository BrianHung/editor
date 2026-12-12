import type { Node, NodeSpec, TagParseRule } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { normalizeLanguage } from "./languages";

/**
 * Whether `node` is a code block: `code_block` itself, not any node whose text is code (an equation's
 * `math_block` is that too, and code-block's commands leave it alone).
 */
export const isCodeBlock = (node: Node | null | undefined): node is Node => node?.type.name === "code_block";

/** The code block at `pos` in `doc`, or null when there is none, `pos` past the end included. */
export function codeBlockAt(doc: Node, pos: number): Node | null {
  if (pos < 0 || pos >= doc.content.size) return null;
  const node = doc.nodeAt(pos);
  return isCodeBlock(node) ? node : null;
}

/**
 * The code block a command acts on: the one at `pos` (or the one in the figure at `pos`), or without
 * `pos` the one the selection is in or has selected, its caption and its figure (`code_figure`) included.
 */
export function targetCodeBlock(state: EditorState, pos?: number): { pos: number; node: Node } | null {
  if (pos !== undefined) {
    if (pos >= 0 && pos < state.doc.content.size && state.doc.nodeAt(pos)?.type.name === "code_figure") pos++;
    const node = codeBlockAt(state.doc, pos);
    return node ? { pos, node } : null;
  }
  const { $from, from, to } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (isCodeBlock(node)) return targetCodeBlock(state, $from.before(depth));
    if (node.type.name === "code_figure") return targetCodeBlock(state, $from.before(depth) + 1);
  }
  const node = $from.nodeAfter;
  return node && from + node.nodeSize === to ? targetCodeBlock(state, from) : null;
}

/** The language a class names: `language-ts`, `lang-ts`, or GitHub's `highlight-source-ts`. */
const languageInClass = (className: string) => /(?:^|\s)(?:language-|lang-|highlight-source-)([\w+#.-]+)/.exec(className)?.[1];

const code = (attrs: (dom: HTMLElement) => string | undefined | false, rule: Omit<TagParseRule, "getAttrs">): TagParseRule => ({
  preserveWhitespace: "full",
  ...rule,
  getAttrs: (dom) => {
    const language = attrs(dom);
    if (language === false) return false;
    // Ours also keep whether lines wrap.
    return { language: normalizeLanguage(language), wrap: dom.hasAttribute("data-wrap") };
  },
});

/** Code from the places people copy it, its language kept: ours, GitLab, GitHub, and any `language-*` class. */
const parseDOM: TagParseRule[] = [
  code((dom) => dom.dataset.language, { tag: "pre[data-language]" }),
  // GitLab: <pre class="code highlight" lang="ts">
  code((dom) => dom.getAttribute("lang") ?? undefined, { tag: "pre.code.highlight[lang]" }),
  // GitHub: <div class="highlight highlight-source-ts"><pre>
  code((dom) => languageInClass(dom.className) ?? false, { tag: "div.highlight", contentElement: "pre" }),
  // Prism, highlight.js, Shiki, Markdown renderers: <pre><code class="language-ts">
  code((dom) => languageInClass(dom.querySelector("[class*=lang-], [class*=language-]")?.className ?? "") ?? languageInClass(dom.className) ?? "", {
    tag: "pre",
  }),
];

/**
 * A block of code in a language (`attrs.language`, '' for plain text), with no marks. `wrap` says
 * whether long lines wrap or scroll. A caption puts it in a `code_figure` (see `codeFigure`).
 */
export const codeBlock: NodeSpec = {
  attrs: { language: { default: "", validate: "string" }, wrap: { default: false, validate: "boolean" } },
  content: "text*",
  marks: "",
  group: "block",
  code: true,
  defining: true,
  parseDOM,
  toDOM: (node) => {
    const { language, wrap } = node.attrs;
    const attrs: Record<string, string> = {};
    if (language) attrs["data-language"] = language;
    if (wrap) attrs["data-wrap"] = "";
    return ["pre", attrs, ["code", 0]];
  },
};
