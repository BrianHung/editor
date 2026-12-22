import { Command, enter, type Extension, keymap, Prec, union } from "@editor-components/core";
import { arrowIsForward } from "@editor-components/core/internal";
import { list } from "@editor-components/extensions/list";
import { cancel, editLast, intoTray, recallNext, recallPrevious, refuse, send, stop } from "./commands";
import { key } from "./state";

/*
 * The box's keys, as named commands bound at high priority: above the text's Enter, Escape and
 * arrows, below an open menu's.
 */

export const sendMessage = Command.define({
  name: "sendMessage",
  keys: ["Enter", "Mod-Enter"],
  prec: Prec.high,
  // No IME check here: `composingKeymap` never hands this command a key while an IME composes, and
  // the Send button should send the word the IME holds.
  fallback: (state, dispatch) => send(state, dispatch) || refuse(state, dispatch) || !!key.getState(state),
});

export const newLine = Command.define({ name: "newLine", keys: ["Shift-Enter"], prec: Prec.high, fallback: enter });

export const cancelEdit = Command.define({ name: "cancelEdit", keys: ["Escape"], prec: Prec.high, fallback: cancel });

export const stopReply = Command.define({ name: "stopReply", keys: ["Escape"], prec: Prec.high, fallback: stop });

export const editLastMessage = Command.define({ name: "editLastMessage", keys: ["ArrowUp"], prec: Prec.high, fallback: editLast });

export const recallPreviousMessage = Command.define({ name: "recallPreviousMessage", keys: ["ArrowUp"], prec: Prec.high, fallback: recallPrevious });
export const recallNextMessage = Command.define({ name: "recallNextMessage", keys: ["ArrowDown"], prec: Prec.high, fallback: recallNext });

export const focusAttachments = Command.define({ name: "focusAttachments", keys: ["ArrowUp"], prec: Prec.high, fallback: intoTray });

/**
 * The arrow pointing back along the line, ← or in right-to-left text →, runs `composer.focusAttachments`
 * while ↑ does: rebinding the command takes the arrow with it.
 */
const backInto =
  (dir: "left" | "right"): Command =>
  (state, dispatch, view) =>
    !arrowIsForward(view, dir, state.selection.head) && Command.keysOf(state, focusAttachments).includes("ArrowUp") && focusAttachments(state, dispatch, view);

/** ← (→ in right-to-left text) at the start of the text goes into the tray, as ↑ does. */
export const trayArrows: Extension = Prec.high(keymap.of({ ArrowLeft: backInto("left"), ArrowRight: backInto("right") }));

/*
 * Key behaviours, each binding one of the box's commands; with none, Enter sends, Shift+Enter
 * starts a line and Escape cancels an edit.
 */

export const sendOnEnter = (): Extension => sendMessage.keys(["Enter", "Mod-Enter"]);

export const sendOnModEnter = (): Extension => sendMessage.keys(["Mod-Enter"]);

export const newLineOnShiftEnter = (): Extension => newLine.keys(["Shift-Enter"]);

export const newLineOnEnter = (): Extension => newLine.keys(["Enter", "Shift-Enter"]);

export const cancelOnEscape = (): Extension => cancelEdit.keys(["Escape"]);

export const recallOnArrows = (): Extension => union(recallPreviousMessage.keys(["ArrowUp"]), recallNextMessage.keys(["ArrowDown"]));

export const editLastOnArrowUp = (): Extension => editLastMessage.keys(["ArrowUp"]);

export const continueListOnSend = (): Extension => union(sendMessage.keyHandlers.of(list.continueOrLeave), newLine.handlers.of(list.continueOrLeave));
