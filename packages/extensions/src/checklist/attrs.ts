import { attrsReader } from "@editor-components/core";
import type { AttributeSpec } from "prosemirror-model";

// Apart from the extension, so the to-do helpers it uses can read a to-do without importing it back.

export const checklistAttrs = { checked: { default: false, validate: "boolean" } } as const satisfies Record<string, AttributeSpec>;

/** Whether a to-do is `checked`. */
export const checklistAttrsOf = attrsReader(checklistAttrs);
