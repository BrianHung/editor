import { markdownRules } from "@editor-components/markdown";
import { defaultNodeWriter } from "./defaults";

/** Headings as `#` to `######`. Setext headings (underlined with `===`) read as headings too. */
export const defineHeadingMarkdown = () =>
  markdownRules.of({
    nodes: { heading: defaultNodeWriter("heading") },
    tokens: { heading: { block: "heading", getAttrs: (token) => ({ level: Number(token.tag.slice(1)) }) } },
  });
