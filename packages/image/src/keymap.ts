import { captionedBlockKeys } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import { toggleImageCaption } from "./commands";

/** The keys around image blocks: arrows, Enter and Backspace in captions, ⌘⌥M for the caption. */
export const imageKeys: Record<string, Command> = {
  ...captionedBlockKeys((node) => node.type.name === "image_block"),
  "Mod-Alt-m": toggleImageCaption(),
};
