import { defineMarkdown } from "@editor-components/markdown";
import { defaultMarkWriter } from "./defaults";

/** Bold as `**`. */
export const defineBoldMarkdown = () => defineMarkdown({ marks: { strong: defaultMarkWriter("strong") }, tokens: { strong: { mark: "strong" } } });
