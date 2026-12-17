import { defineNodes } from "@editor-components/core";

/** The document's root: one or more blocks. */
export const doc = () => defineNodes({ doc: { content: "block+" } });
