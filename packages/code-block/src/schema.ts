import type { NodeSpec, TagParseRule } from "prosemirror-model";
import { normalizeLanguage } from "./languages";

/** The language a class names: `language-ts`, `lang-ts`, or GitHub's `highlight-source-ts`. */
const languageInClass = (className: string) => /(?:^|\s)(?:language-|lang-|highlight-source-)([\w+#.-]+)/.exec(className)?.[1];

const code = (attrs: (dom: HTMLElement) => string | undefined | false, rule: Omit<TagParseRule, "getAttrs">): TagParseRule => ({
  preserveWhitespace: "full",
  ...rule,
  getAttrs: (dom) => {
    const language = attrs(dom);
    return language === false ? false : { language: normalizeLanguage(language) };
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

/** A block of code in a language (`attrs.language`, '' for plain text), with no marks. */
export const codeBlock: NodeSpec = {
  attrs: { language: { default: "", validate: "string" } },
  content: "text*",
  marks: "",
  group: "block",
  code: true,
  defining: true,
  parseDOM,
  toDOM: (node) => ["pre", node.attrs.language ? { "data-language": node.attrs.language } : {}, ["code", 0]],
};
