import { defineNodes } from "@editor-components/core";

/** The document's root: one or more blocks. */
export const defineDoc = () => defineNodes({ doc: { content: "block+" } });
