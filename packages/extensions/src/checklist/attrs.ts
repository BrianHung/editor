import type { AttributeSpec } from "prosemirror-model";

/** A to-do's attributes. */
export const checklistAttrs = { checked: { default: false, validate: "boolean" } } as const satisfies Record<string, AttributeSpec>;
