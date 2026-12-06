import { captionedBlockKeys } from "@editor-components/core";
import { type Command, NodeSelection, TextSelection } from "prosemirror-state";
import { closeEmbedPicker, toggleEmbedCaption } from "./commands";
import { isCaptioned } from "./plugin";

/** Enter on a selected embed or bookmark starts a line below it. */
const enterOnBlock: Command = (state, dispatch) => {
  const { selection } = state;
  const paragraph = state.schema.nodes.paragraph;
  if (!(selection instanceof NodeSelection) || !isCaptioned(selection.node) || !paragraph) return false;
  if (dispatch) {
    const tr = state.tr.insert(selection.to, paragraph.create());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to + 1)).scrollIntoView());
  }
  return true;
};

const keys = captionedBlockKeys(isCaptioned);

/** The keys around embeds and bookmarks: arrows, Enter, Backspace, Escape for the picker, ⌘⌥M for the caption. */
export const embedKeys: Record<string, Command> = {
  ...keys,
  Enter: (state, dispatch, view) => keys.Enter(state, dispatch, view) || enterOnBlock(state, dispatch),
  Escape: closeEmbedPicker(),
  "Mod-Alt-m": toggleEmbedCaption(),
};
