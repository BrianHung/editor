import { type Command, type Content, setContent, editorError, logWarning, mode } from "@editor-components/core";

import { type Attachment, composer, composerOf } from "@editor-components/composer";
import { takesFiles } from "#internal";
import { useCommand, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { EditorState } from "prosemirror-state";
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
  empty: boolean;
  /** The text runs past one line, and has since the box was last emptied. False outside a `Composer.Root`, which measures it. */
  multiline: boolean;
  /** A message was sent and its `onSend` hasn't settled. */
  sending: boolean;
  /** Editing a message already sent. */
  editing: boolean;
  /** A reply is coming in (`Composer.Root`'s `streaming`): nothing sends, and `stop()` applies. */
  streaming: boolean;
  /** The text has focus. False outside a `Composer.Root`, which watches it. */
  focused: boolean;
  /** The editor's mode can't edit (`"comment"` or `"view"`): nothing can be typed or sent. */
  disabled: boolean;
  /**
   * What the box's menus open against, for Base UI's `anchor`: the box, or the app's element, as
   * `Composer.Root`'s `menuAnchor` says; null for the caret, and outside a `Composer.Root`, where a
   * menu opens at its own anchor: call both hooks, then `anchor={menuAnchor ?? anchor}` with `anchor` from
   * `useAutocomplete()`.
   */
  menuAnchor: Element | VirtualAnchor | null;
  /** Whether `send()` would send: something to send, every file uploaded, nothing pending, not disabled, and none of the `composer.sendRule` holding it back. */
  sendable: boolean;
  /** Why the message can't go, from one of the `composer.sendRule`, or null: for a hint beside the box ("1 character too long"). */
  refusal: string | null;
  /** The files in the tray, each with its upload's status; how far each has got is `composer.uploadProgressOf(view)`. */
  attachments: readonly Attachment[];
  /** Whether the box takes files: it was made with `composer({ attachments: true })`. Without, `addAttachments` takes none. */
  canAttach: boolean;
  /** Put files in the tray, from a picker of yours: they start uploading. Returns whether they went in. */
  addAttachments(files: Iterable<File>): boolean;
  /** Take a file out of the tray, stopping its upload. */
  removeAttachment(id: string): boolean;
  /** Upload again a file whose upload failed. */
  retryAttachment(id: string): boolean;
  /**
   * Send the message, or save the edit, as the send key does: it runs `composer.send`, so the command's
   * handlers apply, and a message one of the `composer.sendRule` holds back is refused, for `onRefused` to say
   * why. Returns whether it went.
   */
  send(): boolean;
  /** Leave the edit without saving, as Escape does (`composer.cancelEdit`). */
  cancel(): boolean;
  /** Stop the reply coming in: `onStop` (`composer.stopReply`). */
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
 * `composer()`: a send button that turns into a voice button while empty, inside the box or
 * outside it. What `Composer.Root` measures (`multiline`, `focused`, `menuAnchor`) is its own,
 * and false or null outside one.
 */
export function useComposer(): UseComposer {
  const context = useContext(ComposerContext);
  const view = useEditorView();
  const run = useCommand();
  const defined = useEditorState((state) => !!composerOf(state));
  if (!defined) throw editorError("composer/missing-extension", "useComposer: put composer() in the editor's extension.");
  const empty = useEditorState(composer.isEmpty);
  const sending = useEditorState(composer.isSending);
  const editing = useEditorState(isEditing);
  const streaming = useEditorState(isStreaming);
  const editable = useEditorState(mode.isEditable);
  const sendable = useEditorState(composer.isSendable);
  const refusal = useEditorState(composer.refusalOf);
  const attachments = useEditorState(composer.attachmentsOf);
  const canAttach = useEditorState(takesFiles);
  return useMemo(
    () => ({
      empty,
      multiline: context?.multiline ?? false,
      sending,
      // The Root's prop, which the state follows once it has committed.
      editing: context?.editing ?? editing,
      streaming: context?.streaming ?? streaming,
      focused: context?.focused ?? false,
      disabled: !editable,
      menuAnchor: context?.menuAnchor ?? null,
      sendable,
      refusal,
      attachments,
      canAttach,
      addAttachments: (files: Iterable<File>) => {
        if (!canAttach && process.env.NODE_ENV !== "production")
          logWarning(
            "composer/no-attachments",
            "useComposer().addAttachments: the box takes no files. Make its extension with composer({ attachments: true }).",
          );
        return run(composer.addAttachments(files));
      },
      removeAttachment: (id: string) => run(composer.removeAttachment(id)),
      retryAttachment: (id: string) => run(composer.retryAttachment(id)),
      send: () => {
        // Nothing to send: the send key's command still claims its key, so ask first. A refused
        // message goes on to the command, which tells `onRefused`.
        if (!view || (!composer.isSendable(view.state) && composer.refusalOf(view.state) === null)) return false;
        run(composer.send);
        // A message that went is pending until its `onSend` settles, which is never before now.
        return composer.isSending(view.state);
      },
      cancel: () => run(composer.cancelEdit),
      stop: () => run(composer.stopReply),
      clear: () => {
        run(clearAll);
      },
      focus: () => view?.focus(),
      setContent: (content: Content) => {
        run(setContent(content));
      },
    }),
    [context, empty, sending, editing, streaming, editable, sendable, refusal, attachments, canAttach, run, view],
  );
}
