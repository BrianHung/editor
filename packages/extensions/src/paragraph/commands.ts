import type { Command } from "@editor-components/core";
import { setBlockTypeKeepingAttrs } from "../block-types";

/** Make the selected textblocks paragraphs. */
export const setParagraph: Command = setBlockTypeKeepingAttrs("paragraph");
