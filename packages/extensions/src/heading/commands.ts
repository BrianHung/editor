import type { AttributeSpec } from "prosemirror-model";
import { attrsReader, type Command, toggleBlockType } from "@editor-components/core";
import { setBlockTypeKeepingAttrs } from "../block-types";

export const headingAttrs = { level: { default: 1, validate: "number" } } as const satisfies Record<string, AttributeSpec>;

/** A heading's `level`, 1 to 6. */
export const headingAttrsOf = attrsReader(headingAttrs);

/** Make the selected textblocks headings of `level`. */
export const setHeading = (attrs: { level: number }): Command => setBlockTypeKeepingAttrs("heading", attrs);

/** Make the selected textblocks headings of `level`, or paragraphs again when they already are. */
export const toggleHeading = (attrs: { level: number }): Command => toggleBlockType("heading", attrs);
