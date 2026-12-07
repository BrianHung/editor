import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

/** Inline code in backticks, as many as it needs. */
export const defineCodeMarkdown = () => defineMarkdown({ marks: { code: defaultMarkdownSerializer.marks.code! }, tokens: { code_inline: { mark: "code" } } });
