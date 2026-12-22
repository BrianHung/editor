import { type Extension, onEffect, plugins, Prec, union } from "@editor-components/core";
import { fileDropHandler, filePasteHandler } from "@editor-components/extensions/files";
import { placeholder } from "@editor-components/extensions/placeholder";
import type { EditorView } from "prosemirror-view";
import { addAttachments, convertAttachmentToText, removeAttachment, retryAttachment, canSend } from "./commands";
import { handlersOf, connectComposer } from "./view";
import {
  cancelEdit,
  focusAttachments,
  newLine,
  sendMessage,
  stopReply,
  trayArrows,
  sendOnEnter,
  sendOnModEnter,
  newLineOnEnter,
  newLineOnShiftEnter,
  cancelOnEscape,
  recallOnArrows,
  editLastOnArrowUp,
  continueListOnSend,
  editLastMessage,
  recallNextMessage,
  recallPreviousMessage,
} from "./keys";
import {
  cancelled,
  composerConfig,
  configOf,
  editingLast,
  refused,
  rootSettings,
  stopped,
  isComposerEmpty,
  isSending,
  sendRefusalOf,
  sendRule,
  trayFocusRequested,
  attachmentsOf,
} from "./state";
import type { ComposerOptions } from "./types";
import { composerListener, composerPlugin, attachmentFilesOf, uploadProgressOf } from "./view";
import { pasteAsAttachment } from "./paste";

export type { PasteAsAttachmentOptions } from "./paste";
export { composerConfig, composerOf } from "./state";
export type {
  Attachment,
  AttachmentFile,
  AttachmentFiles,
  ComposerConfig,
  ComposerHandlers,
  ComposerOptions,
  ComposerState,
  SentMessage,
  SendRule,
  SentAttachment,
  UploadProgress,
} from "./types";

/** Files pasted or dropped in the box: the app's `onFiles`, else the tray, else on to the editor. */
function takeFiles(files: File[], view: EditorView): boolean {
  const { onFiles } = handlersOf(view);
  if (!onFiles) return addAttachments(files)(view.state, view.dispatch);
  onFiles(files);
  return true;
}

/**
 * A message box's behaviour for any schema: its keys, a pending send, an edit mode, a placeholder
 * and a tray of uploading files, calling what `Composer.Root` or `composer.connect` connects.
 * `editing`, `placeholder` and `streaming` are where the box starts; see `composerConfig` to change
 * them while it runs.
 */
export function composer({
  attachments = false,
  placeholderDecoration = true,
  editing,
  placeholder: placeholderText,
  streaming,
}: ComposerOptions = {}): Extension {
  return union(
    // What `Composer.Root` swaps in from its props, ahead of the options here.
    rootSettings.of(union()),
    composerConfig.of({ editing, placeholder: placeholderText, streaming }),
    plugins.of(composerPlugin(attachments)),
    composerListener,
    // `composer.cancelEdit`, `composer.editLast`, a refused send and `composer.stopReply` are events: the handler connected to the view now hears each, once.
    onEffect(cancelled, (_, { view }) => handlersOf(view).onCancel?.()),
    onEffect(editingLast, (_, { view }) => handlersOf(view).onEditLast?.()),
    onEffect(refused, (reason, { view }) => handlersOf(view).onRefused?.(reason)),
    onEffect(stopped, (_, { view }) => handlersOf(view).onStop?.()),
    // The defaults' keys, with no bind: a key behaviour anywhere in the editor moves them.
    sendMessage.keymap,
    newLine.keymap,
    cancelEdit.keymap,
    stopReply.keymap,
    attachments ? union(focusAttachments.keymap, trayArrows) : union(),
    placeholder({ text: (_, state) => configOf(state).placeholder, strategy: "doc", decoration: placeholderDecoration }),
    // Before a media block's handlers: in a message box, files are the message's, not its text's.
    Prec.high(
      union(
        filePasteHandler.of(({ files, view }) => takeFiles(files, view)),
        fileDropHandler.of(({ files, view }) => takeFiles(files, view)),
      ),
    ),
  );
}

/** Enter sends, and ⌘Enter (Ctrl+Enter) too. The default. */
composer.sendOnEnter = sendOnEnter;
/** ⌘Enter (Ctrl+Enter) sends, and Enter is the text's: pair it with `newLineOnEnter()`. */
composer.sendOnModEnter = sendOnModEnter;
/** Enter starts a line, and Shift+Enter too, for a box that sends on ⌘Enter (`sendOnModEnter()`). */
composer.newLineOnEnter = newLineOnEnter;
/** Shift+Enter starts a line: the next list item, a line in code, else a new paragraph. The default. */
composer.newLineOnShiftEnter = newLineOnShiftEnter;
/** Escape leaves an edit without saving (`onCancel`), and is the editor's own otherwise. The default. */
composer.cancelOnEscape = cancelOnEscape;
/**
 * ↑ in an empty box brings back the last message sent from it, and again, on its first line, the
 * one before; ↓ on its last line goes forward, to an empty box after the newest. A message recalled
 * and changed is a draft, whose arrows move the caret.
 */
composer.recallOnArrows = recallOnArrows;
/** ↑ in an empty box opens your last message to edit (`onEditLast`); with text, or without `onEditLast`, it moves the caret. */
composer.editLastOnArrowUp = editLastOnArrowUp;
/**
 * In a list, the keys that send and start a line both start the next item, and on an empty item
 * leave the whole list; out of a list, they send and start a line as ever. The Send button still
 * sends: it is the send key's only (`composer.send.keyHandlers`).
 */
composer.continueListOnSend = continueListOnSend;
/**
 * Text pasted at `minLength` characters or more goes to the tray as a text file, `Pasted text.txt`,
 * instead of into the box, as chat apps take a long paste; the app's `onFiles` takes it when it keeps
 * files itself, as a plain file, with no `pasted` mark. A table pasted into a box without tables is
 * measured, and attached, as the text it becomes. Needs `composer({ attachments: true })`; how the chip looks is the tray's
 * (`data-pasted`, `AttachmentLines`, `AttachmentEdit`).
 */
composer.pasteAsAttachment = pasteAsAttachment;

/**
 * Put files in the tray, after those there: each uploads as it goes in, through the app's `upload`.
 * Not an edit. Applies with `composer`'s `attachments`, in a box that can edit.
 */
composer.addAttachments = addAttachments;

/**
 * Put a text file from the tray back into the box as text, a paragraph a line (in code, its lines),
 * over the selection, and take it out of the tray: a pasted text's Edit. Applies to a file whose
 * text is read. Like the paste that put it in the tray, the move is not undone: undo can't bring
 * the file back.
 */
composer.convertAttachmentToText = convertAttachmentToText;

/** Take a file out of the tray, stopping its upload. */
composer.removeAttachment = removeAttachment;

/** Upload again a file whose upload failed. */
composer.retryAttachment = retryAttachment;

/**
 * Whether the message can go now: there is something to send, every file has uploaded, nothing is
 * pending, the editor can edit, and none of the `composer.sendRule` holds it back. What a Send button's
 * `disabled` reads; `composer.send` sends.
 */
composer.canSend = canSend;

/** The files of the tray of the box in `view`, with their previews: a store to subscribe to; null without a composer. */
composer.attachmentFilesOf = attachmentFilesOf;

/** How far each upload in the tray of the box in `view` has got: a store to subscribe to; null without a composer. */
composer.uploadProgressOf = uploadProgressOf;

/**
 * Give the box in `view` what it calls: `onSend`, `onRefused`, `onCancel`, `onEditLast`, `onFiles` and `upload`.
 * `Composer.Root` does this from its props; call it yourself for a box without React. Each handler is
 * read when it is needed, so a getter keeps one live. Returns the disconnect.
 */
composer.connect = connectComposer;

/** Whether there is nothing to send: no text (a mention counts) and no files attached. */
composer.isEmpty = isComposerEmpty;

/** Whether a message was sent and its `onSend` hasn't settled. */
composer.isSending = isSending;

/**
 * Why the message can't go, from the first of the `composer.sendRule` that says, or null. Null too while
 * there is nothing to send: a rule is asked only about a message that would otherwise go.
 */
composer.refusalOf = sendRefusalOf;

/**
 * Rules that hold a message back, each giving the reason it can't go or null; the first reason, in
 * priority order, wins: `sendRules.of((state) => (tooLong(state) ? "Too long" : null))`.
 */
composer.sendRule = sendRule;

/**
 * The tray was asked to take focus (`composer.focusAttachments`, ← or ↑ from the start of the text): an event,
 * not state. `Composer.Attachments` hears it and focuses its last file; a tray of your own listens
 * with `useEffectListener(composer.trayFocusRequested, …)`.
 */
composer.trayFocusRequested = trayFocusRequested;

/** The files in the tray: none without `composer`'s `attachments`. */
composer.attachmentsOf = attachmentsOf;

/** Leave the edit without saving (`onCancel`). Applies only while editing. */
composer.cancelEdit = cancelEdit;

/**
 * Open your last message to edit (`onEditLast`), from an empty box whose app has an `onEditLast`.
 * Bound only by `editLastOnArrowUp()`.
 */
composer.editLast = editLastMessage;

/**
 * Move focus from the start of the text into the tray, to its last file (`Composer.Attachments`
 * takes it). Bound to ↑, and to the arrow that points back (`trayArrows`), in a box with `attachments`.
 */
composer.focusAttachments = focusAttachments;

/** A new line: what Enter is in a page (`enter`), the next list item, a line in code, else a new paragraph. */
composer.newLine = newLine;

/**
 * Bring back the message sent before the one the box shows: from an empty box, the last one sent.
 * Bound only by `recallOnArrows()`.
 */
composer.recallPrevious = recallPreviousMessage;

/** Bring back the message sent after the one the box shows, or an empty box after the newest. Bound only by `recallOnArrows()`. */
composer.recallNext = recallNextMessage;

/** Send the message, or tell `onRefused` why one of the `composer.sendRule` holds it back; the Send button runs it too. */
composer.send = sendMessage;

/** Stop the reply coming in (`onStop`), as the Stop button does. Applies only while one streams. */
composer.stopReply = stopReply;
