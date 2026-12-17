import type { Command } from "@editor-components/core";
import { toggleList } from "../utils/list";

/** Wrap the selection in a toggle list, or lift it out of one. */
export const toggleToggleList: Command = toggleList("toggle_list");
