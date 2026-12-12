import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkWriter } from "./defaults";

/** Inline code in backticks, as many as it needs. */
export const defineCodeMarkdown = () => defineMarkdown({ marks: { code: defaultMarkWriter("code") }, tokens: { code_inline: { mark: "code" } } });
