import { defineMarkdown } from "@editor-components/markdown";
import { emphasisWriter } from "./defaults";

/** Italic as `*`, or `_` where it opens again right after bold closes inside it. */
export const defineItalicMarkdown = () => defineMarkdown({ marks: { em: emphasisWriter("em", "*", "_") }, tokens: { em: { mark: "em" } } });
