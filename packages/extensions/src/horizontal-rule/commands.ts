import { type Command, insertNode } from "@editor-components/core";

/** Insert a horizontal rule at the selection. */
export const insertHorizontalRule: Command = insertNode("horizontal_rule");
