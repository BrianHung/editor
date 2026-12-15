import { definePlugin, type Extension, isEditable, onEffect, Priority, union, withPriority } from "@editor-components/core";
import { Plugin } from "prosemirror-state";
import { defineFileDropHandler, defineFilePasteHandler } from "@editor-components/extensions/files";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import type { EditorView } from "prosemirror-view";
import { addAttachments, attachText, pastedFile } from "./commands";
import { handlersOf } from "./handlers";
import { cancelEdit, focusAttachments, newLine, sendMessage } from "./keys";
import { cancelled, editingLast, key, refused } from "./state";
import type { ComposerOptions } from "./types";
import { composerListener, composerPlugin } from "./view";

export { addAttachments, attachmentToText, attachText, canSend, configureComposer, removeAttachment, retryAttachment } from "./commands";
export { attachmentFilesOf, uploadProgressOf } from "./view";
export { connectComposer } from "./handlers";
export {
  cancelEdit,
  cancelOnEscape,
  continueListOnSend,
  editLastMessage,
  editLastOnArrowUp,
  focusAttachments,
  ignoreKeys,
  newLine,
  newLineOnEnter,
  newLineOnShiftEnter,
  recallNextMessage,
  recallOnArrowUp,
  recallPreviousMessage,
  sendMessage,
  sendOnEnter,
  sendOnModEnter,
} from "./keys";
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

/** Text pasted at `minLength` characters or more: to the app's `onFiles` as a file, else to the tray. */
const longPastes = (minLength: number) =>
  new Plugin({
    props: {
      handlePaste(view, event) {
        const text = event.clipboardData?.getData("text/plain") ?? "";
        if (text.length < minLength || !isEditable(view.state)) return false;
        const { onFiles } = handlersOf(view);
        if (!onFiles) return attachText(text)(view.state, view.dispatch, view);
        const file = pastedFile(text, view);
        if (file) onFiles([file]);
        return !!file;
      },
    },
  });

/** Where a long paste starts, as chat apps measure it: claude.ai's between 4,000 and 6,000 characters, chatgpt.com's between 4,000 and 10,000. */
const LONG_PASTE = 5000;

/**
 * A message box's behaviour for any schema: its keys, a pending send, an edit mode, a placeholder
 * and a tray of uploading files, calling what `Composer.Root` or `connectComposer` connects.
 */
export function defineComposer({ attachments = false, pasteLongTextAsAttachment = false, placeholderDecoration = true }: ComposerOptions = {}): Extension {
  const longPaste = pasteLongTextAsAttachment && (pasteLongTextAsAttachment === true ? LONG_PASTE : (pasteLongTextAsAttachment.minLength ?? LONG_PASTE));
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
        attachments && longPaste ? definePlugin(longPastes(longPaste)) : union(),
        defineFileDropHandler(({ files, view }) => takeFiles(files, view)),
      ),
      Priority.high,
    ),
  );
}
