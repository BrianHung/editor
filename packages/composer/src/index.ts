import { definePlugin, type Extension, onEffect, Priority, union, withPriority } from "@editor-components/core";
import { defineFileDropHandler, defineFilePasteHandler } from "@editor-components/extensions/files";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import type { EditorView } from "prosemirror-view";
import { addAttachments } from "./commands";
import { handlersOf } from "./handlers";
import { cancelEdit, focusAttachments, newLine, sendMessage, stopReply } from "./keys";
import { cancelled, composerConfig, configOf, editingLast, refused, rootSettings, stopped } from "./state";
import type { ComposerOptions } from "./types";
import { composerListener, composerPlugin } from "./view";

export { addAttachments, convertAttachmentToText, canSend, removeAttachment, retryAttachment } from "./commands";
export { attachmentFilesOf, uploadProgressOf } from "./view";
export { connectComposer } from "./handlers";
export { definePasteAsAttachment, type PasteAsAttachmentOptions } from "./paste";
export {
  cancelEdit,
  cancelOnEscape,
  continueListOnSend,
  editLastMessage,
  editLastOnArrowUp,
  focusAttachments,
  newLine,
  newLineOnEnter,
  newLineOnShiftEnter,
  recallNextMessage,
  recallOnArrows,
  recallPreviousMessage,
  sendMessage,
  sendOnEnter,
  sendOnModEnter,
  stopReply,
} from "./keys";
export { attachmentsOf, composerConfig, composerOf, isComposerEmpty, isSending, sendRefusalOf, sendRules, trayFocusRequested } from "./state";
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
export function defineComposer({
  attachments = false,
  placeholderDecoration = true,
  editing,
  placeholder,
  streaming,
}: ComposerOptions = {}): Extension<never, never> {
  return union(
    // What `Composer.Root` swaps in from its props, ahead of the options here.
    rootSettings.of(union()),
    composerConfig.of({ editing, placeholder, streaming }),
    definePlugin(composerPlugin(attachments)),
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
    attachments ? focusAttachments.keymap : union(),
    definePlaceholder({ text: (_, state) => configOf(state).placeholder, strategy: "doc", decoration: placeholderDecoration }),
    // Before a media block's handlers: in a message box, files are the message's, not its text's.
    withPriority(
      union(
        defineFilePasteHandler(({ files, view }) => takeFiles(files, view)),
        defineFileDropHandler(({ files, view }) => takeFiles(files, view)),
      ),
      Priority.high,
    ),
  );
}
