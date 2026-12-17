import { markdownRules, htmlElement } from "@editor-components/markdown";

const element = htmlElement("html_sub", (tag) => /^(sub)$/.test(tag));

/** Subscript as `<sub>`, which Markdown has no syntax for. */
export const defineSubscriptMarkdown = () =>
  markdownRules.of({ marks: { subscript: { open: "<sub>", close: "</sub>" } }, tokens: { html_sub: { mark: "subscript" } }, plugins: [element] });
