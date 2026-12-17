import { attrsReader, type Command, toggleWrap } from "@editor-components/core";
import type { AttributeSpec } from "prosemirror-model";

/** Wrap the selected blocks in a callout, or lift them out of the one they are in. */
export const toggleCallout: Command = toggleWrap("callout");

/** A callout's emoji and the name of its colour; their defaults are `callout`'s options. */
export const calloutAttrs = { icon: { validate: "string" }, color: { validate: "string" } } as const satisfies Record<string, AttributeSpec>;

export const calloutAttrsOf = attrsReader(calloutAttrs);
