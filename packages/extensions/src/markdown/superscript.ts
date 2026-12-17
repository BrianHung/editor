import { markdownRules, htmlElement } from "@editor-components/markdown";

const element = htmlElement("html_sup", (tag) => /^(sup)$/.test(tag));

/** Superscript as `<sup>`, which Markdown has no syntax for. */
export const defineSuperscriptMarkdown = () =>
  markdownRules.of({ marks: { superscript: { open: "<sup>", close: "</sup>" } }, tokens: { html_sup: { mark: "superscript" } }, plugins: [element] });
