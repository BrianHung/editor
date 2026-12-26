import type { NodeSpec } from "prosemirror-model";
import { nodeSpecs } from "@editor-components/core";

// One object for every call, so adding the feature twice adds one spec.
const docSpecs = { doc: { content: "block+" }, text: { group: "inline" } } satisfies Record<string, NodeSpec>;

/** The document's root, one or more blocks, and text, the inline content of every textblock. */
export const doc = () => nodeSpecs.of(docSpecs);
