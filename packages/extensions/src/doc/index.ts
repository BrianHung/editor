import { nodeSpecs } from "@editor-components/core";

/** The document's root: one or more blocks. */
export const doc = () => nodeSpecs.of({ doc: { content: "block+" } });
