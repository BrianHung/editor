import { markdownRules, htmlElement } from "@editor-components/markdown";

const element = htmlElement("html_u", (tag) => /^(u|ins)$/.test(tag));

/** Underline as `<u>`, which Markdown has no syntax for. */
export const defineUnderlineMarkdown = () =>
  markdownRules.of({ marks: { underline: { open: "<u>", close: "</u>" } }, tokens: { html_u: { mark: "underline" } }, plugins: [element] });
