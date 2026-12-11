import { definePlugin, type Extension, onEffect, Priority, union, withPriority } from "@editor-components/core";
import { defineFileDropHandler, defineFilePasteHandler } from "@editor-components/extensions/files";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import type { EditorView } from "prosemirror-view";
import { addAttachments } from "./commands";
import { handlersOf } from "./handlers";
import { cancelEdit, focusAttachments, newLine, sendMessage } from "./keys";
import { cancelled, editingLast, key, refused } from "./state";
import type { ComposerOptions } from "./types";
import { composerListener, composerPlugin } from "./view";

export { addAttachments, canSend, configureComposer, removeAttachment, retryAttachment } from "./commands";
export { attachmentFilesOf } from "./files";
export { connectComposer } from "./handlers";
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
  sendMessage,
  sendOnEnter,
  sendOnModEnter,
} from "./keys";
export { uploadProgressOf } from "./progress";
export { attachmentsOf, composerOf, isEmpty, isPending, refuseSend, sendRefusalOf, trayFocusRequested } from "./state";
export type {
  Attachment,
  AttachmentFile,
  AttachmentFiles,
  ComposerConfig,
  ComposerHandlers,
  ComposerOptions,
  ComposerState,
  Message,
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
 * A message box's behaviour, for any schema, in any editor: its keys (Enter sends, Shift+Enter starts
 * a line, Escape cancels an edit; a key behaviour such as `sendOnModEnter()` moves one), a pending
 * send while `onSend`'s promise settles, an edit mode and a placeholder (`configureComposer`), a tray
 * of files that upload as they go in (`attachments`), and files pasted or dropped going to `onFiles`,
 * else to the tray. What it calls is the app's, connected to the view (`Composer.Root`, or
 * `connectComposer`). Read `composerOf`, `isEmpty`, `isPending` and `attachmentsOf`; ask `canSend`; run `sendMessage`,
 * `addAttachments(files)`, `removeAttachment(id)` and `retryAttachment(id)`.
 */
export function defineComposer({ attachments = false, placeholderDecoration = true }: ComposerOptions = {}): Extension {
  return union(
    definePlugin(composerPlugin(attachments)),
    composerListener,
    // `cancelEdit`, `editLastMessage` and a refused send are events: the handler connected to the view now hears each, once.
    onEffect(cancelled, (_, { view }) => handlersOf(view).onCancel?.()),
    onEffect(editingLast, (_, { view }) => handlersOf(view).onEditLast?.()),
    onEffect(refused, (reason, { view }) => handlersOf(view).onRefused?.(reason)),
    // The defaults' keys, with no bind: a key behaviour anywhere in the editor moves them.
    sendMessage.keymap,
    newLine.keymap,
    cancelEdit.keymap,
    attachments ? focusAttachments.keymap : union(),
    definePlaceholder({ text: (_, state) => key.getState(state)?.placeholder ?? null, strategy: "doc", decoration: placeholderDecoration }),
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
