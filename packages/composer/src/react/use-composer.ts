import { type Content, setContent } from "@editor-components/core";
import { editorError, logWarning } from "@editor-components/core/internal";
import {
  type Attachment,
  addAttachments,
  attachmentsOf,
  cancelEdit,
  composerOf,
  isComposerEmpty,
  isSending,
  removeAttachment,
  canSend as canSendOf,
  retryAttachment,
  sendMessage,
  sendRefusalOf,
  stopReply,
} from "@editor-components/composer";
import { takesFiles } from "#internal";
import { useCommand, useEditable, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { Command, EditorState } from "prosemirror-state";
import { createContext, useContext, useMemo } from "react";

/** What `Composer.Root` knows that the editor's state doesn't yet, or at all: its `editing`, and what it measured. */
export interface ComposerContextValue {
  editing: boolean;
  streaming: boolean;
  placeholder?: string | undefined;
  multiline: boolean;
  focused: boolean;
  /** Given more room by `Composer.Expand`. */
  expanded: boolean;
  setExpanded(expanded: boolean): void;
  /** `menuAnchor`, resolved: null for the caret. */
  menuAnchor: Element | VirtualAnchor | null;
}

export const ComposerContext = createContext<ComposerContextValue | null>(null);

/** What `useComposer` returns. */
export interface UseComposer {
  /** Nothing to send: no text, and no files attached. */
  isEmpty: boolean;
  /** The text runs past one line, and has since the box was last emptied. False outside a `Composer.Root`, which measures it. */
  isMultiline: boolean;
  /** A message was sent and its `onSend` hasn't settled. */
  isPending: boolean;
  /** Editing a message already sent. */
  isEditing: boolean;
  /** A reply is coming in (`Composer.Root`'s `streaming`): nothing sends, and `stop()` applies. */
  isStreaming: boolean;
  /** The text has focus. False outside a `Composer.Root`, which watches it. */
  isFocused: boolean;
  /** The editor's mode can't edit (`"comment"` or `"view"`): nothing can be typed or sent. */
  isDisabled: boolean;
  /**
   * What the box's menus open against, for Base UI's `anchor`: the box, or the app's element, as
   * `Composer.Root`'s `menuAnchor` says; null for the caret, and outside a `Composer.Root`, where a
   * menu opens at its own anchor: call both hooks, then `anchor={menuAnchor ?? anchor}` with `anchor` from
   * `useAutocomplete()`.
   */
  menuAnchor: Element | VirtualAnchor | null;
  /** Whether `send()` would send: something to send, every file uploaded, nothing pending, not disabled, and none of the `sendRules` holding it back. */
  canSend: boolean;
  /** Why the message can't go, from one of the `sendRules`, or null: for a hint beside the box ("1 character too long"). */
  refusal: string | null;
  /** The files in the tray, each with its upload's status; how far each has got is `uploadProgressOf(view)`. */
  attachments: readonly Attachment[];
  /** Whether the box takes files: it was made with `defineComposer({ attachments: true })`. Without, `addFiles` takes none. */
  canAttach: boolean;
  /** Put files in the tray, from a picker of yours: they start uploading. Returns whether they went in. */
  addFiles(files: Iterable<File>): boolean;
  /** Take a file out of the tray, stopping its upload. */
  removeAttachment(id: string): boolean;
  /** Upload again a file whose upload failed. */
  retry(id: string): boolean;
  /**
   * Send the message, or save the edit, as the send key does: it runs `sendMessage`, so the command's
   * handlers apply, and a message one of the `sendRules` holds back is refused, for `onRefused` to say
   * why. Returns whether it went.
   */
  send(): boolean;
  /** Leave the edit without saving, as Escape does (`cancelEdit`). */
  cancel(): boolean;
  /** Stop the reply coming in: `onStop` (`stopReply`). */
  stop(): boolean;
  /** Empty the box. */
  clear(): void;
  /** Focus the text. */
  focus(): void;
  /** Replace what the box holds: a draft, a quoted message. */
  setContent(content: Content): void;
}

const clearAll: Command = (state, dispatch) => {
  dispatch?.(state.tr.delete(0, state.doc.content.size));
  return true;
};

/** What `useComposer` and `Composer.Root` read of the settings in the state. */
export const isEditing = (state: EditorState) => !!composerOf(state)?.editing;
export const isStreaming = (state: EditorState) => !!composerOf(state)?.streaming;

/**
 * The box's state and what it can do, for a part of your own anywhere in an editor with
 * `defineComposer()`: a send button that turns into a voice button while empty, inside the box or
 * outside it. What `Composer.Root` measures (`isMultiline`, `isFocused`, `menuAnchor`) is its own,
 * and false or null outside one.
 */
export function useComposer(): UseComposer {
  const context = useContext(ComposerContext);
  const view = useEditorView();
  const run = useCommand();
  const defined = useEditorState((state) => !!composerOf(state));
  if (!defined) throw editorError("composer/missing-extension", "useComposer: put defineComposer() in the editor's extension.");
  const empty = useEditorState(isComposerEmpty);
  const pending = useEditorState(isSending);
  const editing = useEditorState(isEditing);
  const streaming = useEditorState(isStreaming);
  const editable = useEditable();
  const canSend = useEditorState(canSendOf);
  const refusal = useEditorState(sendRefusalOf);
  const attachments = useEditorState(attachmentsOf);
  const canAttach = useEditorState(takesFiles);
  return useMemo(
    () => ({
      isEmpty: empty,
      isMultiline: context?.multiline ?? false,
      isPending: pending,
      // The Root's prop, which the state follows once it has committed.
      isEditing: context?.editing ?? editing,
      isStreaming: context?.streaming ?? streaming,
      isFocused: context?.focused ?? false,
      isDisabled: !editable,
      menuAnchor: context?.menuAnchor ?? null,
      canSend,
      refusal,
      attachments,
      canAttach,
      addFiles: (files: Iterable<File>) => {
        if (!canAttach && process.env.NODE_ENV !== "production")
          logWarning(
            "composer/no-attachments",
            "useComposer().addFiles: the box takes no files. Make its extension with defineComposer({ attachments: true }).",
          );
        return run(addAttachments(files));
      },
      removeAttachment: (id: string) => run(removeAttachment(id)),
      retry: (id: string) => run(retryAttachment(id)),
      send: () => {
        // Nothing to send: the send key's command still claims its key, so ask first. A refused
        // message goes on to the command, which tells `onRefused`.
        if (!view || (!canSendOf(view.state) && sendRefusalOf(view.state) === null)) return false;
        run(sendMessage);
        // A message that went is pending until its `onSend` settles, which is never before now.
        return isSending(view.state);
      },
      cancel: () => run(cancelEdit),
      stop: () => run(stopReply),
      clear: () => {
        run(clearAll);
      },
      focus: () => view?.focus(),
      setContent: (content: Content) => {
        run(setContent(content));
      },
    }),
    [context, empty, pending, editing, streaming, editable, canSend, refusal, attachments, canAttach, run, view],
  );
}
