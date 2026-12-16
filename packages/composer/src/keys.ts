import { defineCommand, enter, type Extension, Priority, union } from "@editor-components/core";
import { continueOrLeaveList } from "@editor-components/extensions/list";
import { cancel, editLast, intoTray, recallNext, recallPrevious, refuse, send, stop } from "./commands";
import { key } from "./state";

/*
 * The box's keys, as named commands bound at high priority: above the text's Enter, Escape and
 * arrows, below an open menu's.
 */

/** Send the message, or tell `onRefused` why one of the `sendRules` holds it back; the Send button runs it too. */
export const sendMessage = defineCommand({
  name: "sendMessage",
  keys: ["Enter", "Mod-Enter"],
  priority: Priority.high,
  // No IME check here: `composingKeymap` never hands this command a key while an IME composes, and
  // the Send button should send the word the IME holds.
  fallback: (state, dispatch) => send(state, dispatch) || refuse(state, dispatch) || !!key.getState(state),
});

/** A new line: what Enter is in a page (`enter`), the next list item, a line in code, else a new paragraph. */
export const newLine = defineCommand({ name: "newLine", keys: ["Shift-Enter"], priority: Priority.high, fallback: enter });

/** Leave the edit without saving (`onCancel`). Applies only while editing. */
export const cancelEdit = defineCommand({ name: "cancelEdit", keys: ["Escape"], priority: Priority.high, fallback: cancel });

/** Stop the reply coming in (`onStop`), as the Stop button does. Applies only while one streams. */
export const stopReply = defineCommand({ name: "stopReply", keys: ["Escape"], priority: Priority.high, fallback: stop });

/**
 * Open your last message to edit (`onEditLast`), from an empty box whose app has an `onEditLast`.
 * Bound only by `editLastOnArrowUp()`.
 */
export const editLastMessage = defineCommand({ name: "editLastMessage", keys: ["ArrowUp"], priority: Priority.high, fallback: editLast });

/**
 * Bring back the message sent before the one the box shows (`recallPrevious`), and the one after
 * (`recallNext`): from an empty box, the last one sent. Bound only by `recallOnArrows()`.
 */
export const recallPreviousMessage = defineCommand({ name: "recallPreviousMessage", keys: ["ArrowUp"], priority: Priority.high, fallback: recallPrevious });
export const recallNextMessage = defineCommand({ name: "recallNextMessage", keys: ["ArrowDown"], priority: Priority.high, fallback: recallNext });

/**
 * Move focus from the start of the text into the tray, to its last file (`Composer.Attachments`
 * takes it). Bound to ← and ↑ in a box with `attachments`.
 */
export const focusAttachments = defineCommand({ name: "focusAttachments", keys: ["ArrowLeft", "ArrowUp"], priority: Priority.high, fallback: intoTray });

/*
 * Key behaviours, each binding one of the box's commands; with none, Enter sends, Shift+Enter
 * starts a line and Escape cancels an edit.
 */

/** Enter sends, and ⌘Enter (Ctrl+Enter) too. The default. */
export const sendOnEnter = (): Extension<never, never> => sendMessage.bind(["Enter", "Mod-Enter"]);

/** ⌘Enter (Ctrl+Enter) sends, and Enter is the text's: pair it with `newLineOnEnter()`. */
export const sendOnModEnter = (): Extension<never, never> => sendMessage.bind(["Mod-Enter"]);

/** Shift+Enter starts a line: the next list item, a line in code, else a new paragraph. The default. */
export const newLineOnShiftEnter = (): Extension<never, never> => newLine.bind(["Shift-Enter"]);

/** Enter starts a line, and Shift+Enter too, for a box that sends on ⌘Enter (`sendOnModEnter()`). */
export const newLineOnEnter = (): Extension<never, never> => newLine.bind(["Enter", "Shift-Enter"]);

/** Escape leaves an edit without saving (`onCancel`), and is the editor's own otherwise. The default. */
export const cancelOnEscape = (): Extension<never, never> => cancelEdit.bind(["Escape"]);

/**
 * ↑ in an empty box brings back the last message sent from it, and again, on its first line, the
 * one before; ↓ on its last line goes forward, to an empty box after the newest. A message recalled
 * and changed is a draft, whose arrows move the caret.
 */
export const recallOnArrows = (): Extension<never, never> => union(recallPreviousMessage.bind(["ArrowUp"]), recallNextMessage.bind(["ArrowDown"]));

/** ↑ in an empty box opens your last message to edit (`onEditLast`); with text, or without `onEditLast`, it moves the caret. */
export const editLastOnArrowUp = (): Extension<never, never> => editLastMessage.bind(["ArrowUp"]);

/**
 * In a list, the keys that send and start a line both start the next item, and on an empty item
 * leave the whole list; out of a list, they send and start a line as ever. The Send button still
 * sends: it is the send key's only (`sendMessage.keyHandler`).
 */
export const continueListOnSend = (): Extension<never, never> => union(sendMessage.keyHandler(continueOrLeaveList), newLine.handler(continueOrLeaveList));
