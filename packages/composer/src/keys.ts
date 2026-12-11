import { defineCommand, enter, type Extension, Priority, union } from "@editor-components/core";
import { continueList } from "@editor-components/extensions/list";
import { cancel, editLast, intoTray, refuse, send } from "./commands";
import { key } from "./state";

/*
 * The box's keys, as named commands: a key runs one, so a key, a button and a phone's return key do
 * the same. The behaviours below bind them (`sendOnEnter()`), and an app moves one with `bind`
 * (`sendMessage.bind(["Mod-Enter"])`), takes it off its keys with `bind([])`, or claims its key first
 * with a handler (`sendMessage.handler(continueList())`). They are bound at high priority, above the
 * text's own Enter, Escape and arrows, and below a menu's (highest), so an open `@` menu takes Enter
 * and Escape first.
 */

/**
 * Send the message (`send`), or, when a `refuseSend` rule holds it back, tell `onRefused` why. With
 * nothing to send, the key still does nothing else, as in every chat box; while an IME composes, it
 * is the IME's. The Send button (`Composer.Send`, `useComposer().send()`) runs it too, so a handler on
 * it applies to every send; a handler for the keys alone is a `keyHandler` (`continueListOnSend()`).
 * A rule about whether a message may go is `refuseSend`, not a handler: a handler is a command, run
 * without `dispatch` whenever something asks whether it applies.
 */
export const sendMessage = defineCommand({
  name: "sendMessage",
  keys: ["Enter", "Mod-Enter"],
  priority: Priority.high,
  fallback: (state, dispatch, view) => !view?.composing && (send(state, dispatch) || refuse(state, dispatch) || !!key.getState(state)),
});

/** A new line: what Enter is in a page (`enter`), the next list item, a line in code, else a new paragraph. */
export const newLine = defineCommand({ name: "newLine", keys: ["Shift-Enter"], priority: Priority.high, fallback: enter });

/** Leave the edit without saving (`onCancel`). Applies only while editing. */
export const cancelEdit = defineCommand({ name: "cancelEdit", keys: ["Escape"], priority: Priority.high, fallback: cancel });

/**
 * Open your last message to edit (`onEditLast`), from an empty box whose app has an `onEditLast`.
 * Bound only by `editLastOnArrowUp()`.
 */
export const editLastMessage = defineCommand({ name: "editLastMessage", keys: ["ArrowUp"], priority: Priority.high, fallback: editLast });

/**
 * Move focus from the start of the text into the tray, to its last file (`Composer.Attachments`
 * takes it). Bound to ← and ↑ in a box with `attachments`.
 */
export const focusAttachments = defineCommand({ name: "focusAttachments", keys: ["ArrowLeft", "ArrowUp"], priority: Priority.high, fallback: intoTray });

/*
 * Key behaviours: which key runs which of the box's commands, each a plain extension to `union` into
 * the box's. Each binds one command (`command.bind(keys)`), so pick one per command; a bind placed
 * above another, at a higher priority, wins. With none, the box sends on Enter, starts a line on
 * Shift+Enter and cancels an edit on Escape: `sendOnEnter()`, `newLineOnShiftEnter()` and
 * `cancelOnEscape()`.
 *
 *   union(sendOnModEnter(), newLineOnEnter())        // ⌘Enter sends, Enter starts a line
 *   union(continueListOnSend(), editLastOnArrowUp())  // in a list Enter adds an item; ↑ edits your last
 *   union(sendOnModEnter(), withPriority(sendMessage.bind(["Mod-Enter", "Alt-Enter"]), Priority.high))  // and Alt+Enter
 */

/** Enter sends, and ⌘Enter (Ctrl+Enter) too. The default. */
export const sendOnEnter = (): Extension => sendMessage.bind(["Enter", "Mod-Enter"]);

/** ⌘Enter (Ctrl+Enter) sends, and Enter is the text's: pair it with `newLineOnEnter()`. */
export const sendOnModEnter = (): Extension => sendMessage.bind(["Mod-Enter"]);

/** Shift+Enter starts a line: the next list item, a line in code, else a new paragraph. The default. */
export const newLineOnShiftEnter = (): Extension => newLine.bind(["Shift-Enter"]);

/** Enter starts a line, and Shift+Enter too, for a box that sends on ⌘Enter (`sendOnModEnter()`). */
export const newLineOnEnter = (): Extension => newLine.bind(["Enter", "Shift-Enter"]);

/** Escape leaves an edit without saving (`onCancel`), and is the editor's own otherwise. The default. */
export const cancelOnEscape = (): Extension => cancelEdit.bind(["Escape"]);

/** ↑ in an empty box opens your last message to edit (`onEditLast`); with text, or without `onEditLast`, it moves the caret. */
export const editLastOnArrowUp = (): Extension => editLastMessage.bind(["ArrowUp"]);

/**
 * In a list, the keys that send and start a line both start the next item, and on an empty item
 * leave the whole list; out of a list, they send and start a line as ever. The Send button still
 * sends: it is the send key's only (`sendMessage.keyHandler`).
 */
export const continueListOnSend = (): Extension =>
  union(sendMessage.keyHandler(continueList({ leave: "list" })), newLine.handler(continueList({ leave: "list" })));
