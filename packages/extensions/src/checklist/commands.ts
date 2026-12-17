import type { Command } from "@editor-components/core";
import { setBlockTypeKeepingAttrs } from "../block-types";

/** Make the selected textblocks to-dos. */
export const setChecklist: Command = setBlockTypeKeepingAttrs("checklist_item");
