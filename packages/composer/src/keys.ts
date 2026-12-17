import { Command, enter, type Extension, Prec, union } from "@editor-components/core";
import { continueOrLeaveList } from "@editor-components/extensions/list";
import { cancel, editLast, intoTray, recallNext, recallPrevious, refuse, send, stop } from "./commands";
import { key } from "./state";

/*
 * The box's keys, as named commands bound at high priority: above the text's Enter, Escape and
 * arrows, below an open menu's.
 */

/** Send the message, or tell `onRefused` why one of the `sendRule` holds it back; the Send button runs it too. */
export const sendMessage = Command.define({
  name: "sendMessage",
  keys: ["Enter", "Mod-Enter"],
  prec: Prec.high,
  // No IME check here: `composingKeymap` never hands this command a key while an IME composes, and
  // the Send button should send the word the IME holds.
  fallback: (state, dispatch) => send(state, dispatch) || refuse(state, dispatch) || !!key.getState(state),
});

/** A new line: what Enter is in a page (`enter`), the next list item, a line in code, else a new paragraph. */
export const newLine = Command.define({ name: "newLine", keys: ["Shift-Enter"], prec: Prec.high, fallback: enter });

/** Leave the edit without saving (`onCancel`). Applies only while editing. */
export const cancelEdit = Command.define({ name: "cancelEdit", keys: ["Escape"], prec: Prec.high, fallback: cancel });

/** Stop the reply coming in (`onStop`), as the Stop button does. Applies only while one streams. */
export const stopReply = Command.define({ name: "stopReply", keys: ["Escape"], prec: Prec.high, fallback: stop });

/**
 * Open your last message to edit (`onEditLast`), from an empty box whose app has an `onEditLast`.
 * Bound only by `editLastOnArrowUp()`.
 */
export const editLastMessage = Command.define({ name: "editLastMessage", keys: ["ArrowUp"], prec: Prec.high, fallback: editLast });

/**
 * Bring back the message sent before the one the box shows (`recallPrevious`), and the one after
 * (`recallNext`): from an empty box, the last one sent. Bound only by `recallOnArrows()`.
 */
export const recallPreviousMessage = Command.define({ name: "recallPreviousMessage", keys: ["ArrowUp"], prec: Prec.high, fallback: recallPrevious });
export const recallNextMessage = Command.define({ name: "recallNextMessage", keys: ["ArrowDown"], prec: Prec.high, fallback: recallNext });

/**
 * Move focus from the start of the text into the tray, to its last file (`Composer.Attachments`
 * takes it). Bound to ← and ↑ in a box with `attachments`.
 */
export const focusAttachments = Command.define({ name: "focusAttachments", keys: ["ArrowLeft", "ArrowUp"], prec: Prec.high, fallback: intoTray });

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

export const continueListOnSend = (): Extension => union(sendMessage.keyHandler(continueOrLeaveList), newLine.handler(continueOrLeaveList));
