import { attrsReader } from "@editor-components/core";
import type { AttributeSpec } from "prosemirror-model";

/** prosemirror-flat-list's attributes, with the types it gives them. */
export const flatListAttrs = {
  kind: { default: "bullet", splittable: true, validate: "string" },
  order: { default: null, validate: "number|null" },
  checked: { default: false, validate: "boolean" },
  collapsed: { default: false, validate: "boolean" },
} as const satisfies Record<string, AttributeSpec & { splittable?: boolean | undefined }>;

/** A flat list item's `kind` (an `ItemKind`), its `order` when it starts a numbering again, and a to-do's `checked`. */
export const flatListAttrsOf = attrsReader(flatListAttrs);
