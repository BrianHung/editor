import { defineMarkdown } from "@editor-components/markdown";
import { emphasisWriter } from "./defaults";

/** Bold as `**`, or `__` where it opens again right after italic closes inside it. */
export const defineBoldMarkdown = () => defineMarkdown({ marks: { strong: emphasisWriter("strong", "**", "__") }, tokens: { strong: { mark: "strong" } } });
