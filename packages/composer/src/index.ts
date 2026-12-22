import { type Extension, onEffect, plugins, Prec, union } from "@editor-components/core";
import { fileDropHandler, filePasteHandler } from "@editor-components/extensions/files";
import { placeholder } from "@editor-components/extensions/placeholder";
import type { EditorView } from "prosemirror-view";
import { addAttachments } from "./commands";
import { handlersOf } from "./handlers";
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
} from "./keys";
import { cancelled, composerConfig, configOf, editingLast, refused, rootSettings, stopped } from "./state";
import type { ComposerOptions } from "./types";
import { composerListener, composerPlugin } from "./view";
import { pasteAsAttachment } from "./paste";

export { addAttachments, convertAttachmentToText, canSend, removeAttachment, retryAttachment } from "./commands";
export { attachmentFilesOf, uploadProgressOf } from "./view";
export { connectComposer } from "./handlers";
export type { PasteAsAttachmentOptions } from "./paste";
export {
  cancelEdit,
  editLastMessage,
  focusAttachments,
  newLine,
  recallNextMessage,
  recallPreviousMessage,
  sendMessage,
  stopReply,
} from "./keys";
export { attachmentsOf, composerConfig, composerOf, isComposerEmpty, isSending, sendRefusalOf, sendRule, trayFocusRequested } from "./state";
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
 * and a tray of uploading files, calling what `Composer.Root` or `connectComposer` connects.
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
    // `cancelEdit`, `editLastMessage`, a refused send and `stopReply` are events: the handler connected to the view now hears each, once.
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
 * sends: it is the send key's only (`sendMessage.keyHandler`).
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
