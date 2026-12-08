import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkWriter } from "./defaults";

/** Italic as `*`. */
export const defineItalicMarkdown = () => defineMarkdown({ marks: { em: defaultMarkWriter("em") }, tokens: { em: { mark: "em" } } });
