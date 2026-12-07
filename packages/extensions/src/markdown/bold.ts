import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

/** Bold as `**`. */
export const defineBoldMarkdown = () => defineMarkdown({ marks: { strong: defaultMarkdownSerializer.marks.strong! }, tokens: { strong: { mark: "strong" } } });
