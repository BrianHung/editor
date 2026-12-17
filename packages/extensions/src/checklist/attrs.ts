import { attrsReader } from "@editor-components/core";
import type { AttributeSpec } from "prosemirror-model";

/** A to-do's attributes. */
export const checklistAttrs = { checked: { default: false, validate: "boolean" } } as const satisfies Record<string, AttributeSpec>;

/** Whether a to-do is `checked`. */
export const checklistAttrsOf = attrsReader(checklistAttrs);
