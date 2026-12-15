import { isActive } from "@editor-components/core";
import type { BlockType } from "../block-types";
import { setBlockTypeKeepingAttrs, turnInto } from "../block-types/turn-into";

/**
 * Text, the plain paragraph: what `blockTypesOf` reports for a schema with a `paragraph` node that no
 * extension gave a block type (one a CRDT binding brings), so "Turn into" can always go back to it.
 * `defineParagraph` adds it with its key.
 */
export const textBlockType: BlockType = {
  id: "text",
  title: "Text",
  description: "Just start writing with plain text.",
  group: "text",
  keywords: ["paragraph"],
  icon: "text",
  node: "paragraph",
  turnInto: turnInto(setBlockTypeKeepingAttrs("paragraph")),
  isActive: (state) => isActive(state, "paragraph"),
};
