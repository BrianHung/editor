import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";

/** Italic as `*`. */
export const defineItalicMarkdown = () => defineMarkdown({ marks: { em: defaultMarkdownSerializer.marks.em! }, tokens: { em: { mark: "em" } } });
