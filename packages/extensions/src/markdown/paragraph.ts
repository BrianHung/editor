import { markdownRules } from "@editor-components/markdown";
import { defaultNodeWriter } from "./defaults";

/** Paragraphs as Markdown. An empty paragraph has no Markdown, so it is left out. */
export const defineParagraphMarkdown = () =>
  markdownRules.of({
    nodes: { paragraph: defaultNodeWriter("paragraph"), text: defaultNodeWriter("text") },
    tokens: { paragraph: { block: "paragraph" } },
  });
