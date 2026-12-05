import { defineNodeSpec } from "@editor-components/core";

/** The document's root: one or more blocks. */
export const defineDoc = () => defineNodeSpec({ name: "doc", content: "block+", topNode: true });
