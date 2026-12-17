import { nodeSpecs } from "@editor-components/core";

/** The document's root, one or more blocks, and text, the inline content of every textblock. */
export const doc = () => nodeSpecs.of({ doc: { content: "block+" }, text: { group: "inline" } });
