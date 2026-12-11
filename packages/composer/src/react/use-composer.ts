import { type Content, setContent } from "@editor-components/core";
import { cancel, isEmpty, isPending, send } from "@editor-components/composer";
import { useCommand, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { createContext, useContext, useMemo } from "react";

/** What `Composer.Root` knows that the editor's state doesn't: its props, and what it measured. */
export interface ComposerContextValue {
  placeholder?: string;
  editing: boolean;
  disabled: boolean;
  multiline: boolean;
  focused: boolean;
  /** `menuAnchor`, resolved: null for the caret. */
  menuAnchor: Element | VirtualAnchor | null;
}

export const ComposerContext = createContext<ComposerContextValue | null>(null);

/** What `useComposer` returns. */
export interface UseComposer {
  /** Nothing to send: no text, and no files attached. */
  isEmpty: boolean;
  /** The text runs past one line, and has since the box was last emptied. */
  isMultiline: boolean;
  /** A message was sent and its `onSend` hasn't settled. */
  isPending: boolean;
  /** Editing a message already sent. */
  isEditing: boolean;
  /** The text has focus. */
  isFocused: boolean;
  isDisabled: boolean;
  /**
   * What the box's menus open against, for Base UI's `anchor`: the box, or the app's element, as
   * `Composer.Root`'s `menuAnchor` says; null for the caret, where a menu opens at its own anchor
   * (`anchor={menuAnchor ?? useAutocomplete().anchor}`).
   */
  menuAnchor: Element | VirtualAnchor | null;
  /** Whether `send()` would send: something to send, nothing pending, not disabled. */
  canSend: boolean;
  /** Send the message, or save the edit, as the send key does. Returns whether it went. */
  send(): boolean;
  /** Leave the edit without saving, as Escape does. */
  cancel(): boolean;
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

/** The box's state and what it can do, for a part of your own inside `Composer.Root`: a send button that turns into a voice button while empty. */
export function useComposer(): UseComposer {
  const context = useContext(ComposerContext);
  if (!context) throw new Error("useComposer: call it inside a Composer.Root.");
  const view = useEditorView();
  const run = useCommand();
  const empty = useEditorState(isEmpty);
  const pending = useEditorState(isPending);
  const canSend = useEditorState((state) => send()(state));
  return useMemo(
    () => ({
      isEmpty: empty,
      isMultiline: context.multiline,
      isPending: pending,
      isEditing: context.editing,
      isFocused: context.focused,
      isDisabled: context.disabled,
      menuAnchor: context.menuAnchor,
      canSend,
      send: () => run(send()),
      cancel: () => run(cancel()),
      clear: () => {
        run(clearAll);
      },
      focus: () => view?.focus(),
      setContent: (content: Content) => {
        run(setContent(content));
      },
    }),
    [context, empty, pending, canSend, run, view],
  );
}
