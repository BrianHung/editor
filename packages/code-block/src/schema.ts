import type { Node, NodeSpec, TagParseRule } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { normalizeLanguage } from "./languages";

/** The code block at `pos` in `doc`, or null when there is none, `pos` past the end included. */
/** A code block's language, `""` for plain text. */
export const codeLanguageOf = (node: Node): string => (typeof node.attrs.language === "string" ? node.attrs.language : "");

/** A code block's caption, or `null` when it has none (an empty string is one being written). */
export const codeCaptionOf = (node: Node): string | null => (typeof node.attrs.caption === "string" ? node.attrs.caption : null);

export function codeBlockAt(doc: Node, pos: number): Node | null {
  if (pos < 0 || pos >= doc.content.size) return null;
  const node = doc.nodeAt(pos);
  return node?.type.spec.code && node.isTextblock ? node : null;
}

/** The code block a command acts on: the one at `pos`, or without `pos` the one the selection is in or has selected. */
export function targetCodeBlock(state: EditorState, pos?: number): { pos: number; node: Node } | null {
  if (pos !== undefined) {
    const node = codeBlockAt(state.doc, pos);
    return node ? { pos, node } : null;
  }
  const { $from, from, to } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.spec.code) return targetCodeBlock(state, $from.before(depth));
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
    // Ours also keep whether lines wrap and the caption.
    const caption = dom.getAttribute("data-caption");
    return { language: normalizeLanguage(language), wrap: dom.hasAttribute("data-wrap"), caption };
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
 * whether long lines wrap or scroll; `caption` is the words under it, or null for none.
 */
export const codeBlock: NodeSpec = {
  attrs: { language: { default: "", validate: "string" }, wrap: { default: false, validate: "boolean" }, caption: { default: null, validate: "string|null" } },
  content: "text*",
  marks: "",
  group: "block",
  code: true,
  defining: true,
  parseDOM,
  toDOM: (node) => {
    const { language, wrap, caption } = node.attrs;
    const attrs: Record<string, string> = {};
    if (language) attrs["data-language"] = language;
    if (wrap) attrs["data-wrap"] = "";
    if (caption !== null) attrs["data-caption"] = caption;
    return ["pre", attrs, ["code", 0]];
  },
};
