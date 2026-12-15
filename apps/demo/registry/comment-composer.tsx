"use client";

import { Popover } from "@base-ui/react/popover";
import { defineComposer, type Message, newLineOnEnter, newLineOnShiftEnter, sendOnEnter, sendOnModEnter } from "@editor-components/composer";
import { type Composer, ComposerLabels } from "@editor-components/composer/react";
import { type Content, type Extension, union } from "@editor-components/core";
import { Editor, rangeAnchor, useEditorView, usePortalContainer } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useContext, useMemo, useState } from "react";
import { defineMessage, MessageComposer, type MessageComposerProps, useComposer } from "@/components/message-composer";

export interface CommentComposerProps extends MessageComposerProps {
  /** The editor's extension, in place of `union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage())`. Read once. */
  extension?: Extension;
  /** What it starts with: the comment being edited. Read once. */
  defaultContent?: Content;
  /** Files attached, above the text. */
  attached?: ReactNode;
  /** Before send: attach, emoji. */
  actions?: ReactNode;
  /** Menus: `<MentionMenu sections={…} />` for people and pages. */
  children?: ReactNode;
  /** Focus the text as it mounts: the caret at the end (`true`), or the start (`"start"`). Read once. */
  autoFocus?: Composer.ContentProps["autoFocus"];
}

/** Send, or Save while editing: an arrow in a circle, or the word in a pill. */
function CommentSend() {
  const { isEditing } = useComposer();
  const labels = useContext(ComposerLabels);
  return (
    <MessageComposer.Send className="in-data-editing:w-auto in-data-editing:px-2.5 in-data-editing:font-medium in-data-editing:text-[13px]">
      {isEditing ? labels.save : undefined}
    </MessageComposer.Send>
  );
}

/**
 * A comment box for an issue or a page: an editor of its own, and `MessageComposer`'s parts in it,
 * the text, then its actions, Cancel and send at the end. ⌘Enter sends and Enter starts a line (pass
 * `extension={union(defineComposer(), defineMessage())}` for Enter to send), menus open below the
 * line, and with `editing` and `defaultContent` it starts with the comment, has Cancel and Save, and
 * Escape cancels.
 */
export function CommentComposer({ extension, defaultContent, menuSide = "bottom", attached, actions, autoFocus, children, ...props }: CommentComposerProps) {
  const [made] = useState(() => extension ?? union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage()));
  return (
    <Editor.Root extension={made} defaultContent={defaultContent}>
      <MessageComposer menuSide={menuSide} {...props}>
        {attached && <MessageComposer.Header>{attached}</MessageComposer.Header>}
        <MessageComposer.Content autoFocus={autoFocus} />
        <MessageComposer.Footer>
          <MessageComposer.Start />
          <MessageComposer.End className="gap-1">
            {actions}
            <MessageComposer.Cancel />
            <CommentSend />
          </MessageComposer.End>
        </MessageComposer.Footer>
        {children}
      </MessageComposer>
    </Editor.Root>
  );
}

/** A comment sent on the selection, the text it is on still selected in `view`: anchor a thread to it (`addComment`). */
export type CommentHandler = (view: EditorView, comment: Message) => unknown;

export interface CommentPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSend: CommentHandler;
  placeholder?: string;
}

/**
 * A comment box in a popover under the editor's selection. It takes focus as it opens, so what is
 * typed next is the comment, and the selected text stays shaded. Enter sends and Shift+Enter starts
 * a line; a send or Escape closes it and puts focus back in the text, and a click away closes it and
 * leaves focus where the click put it.
 */
export function CommentPopover({ open, onOpenChange, onSend, placeholder = "Add a comment…" }: CommentPopoverProps) {
  const view = useEditorView();
  const container = usePortalContainer();
  const [extension] = useState(() => union(defineComposer(), sendOnEnter(), newLineOnShiftEnter(), defineMessage()));
  const anchor = useMemo(() => (open && view ? rangeAnchor(view, view.state.selection) : null), [open, view]);
  const close = (refocus: boolean) => {
    onOpenChange(false);
    if (refocus) view?.focus();
  };
  return (
    <Popover.Root open={open} onOpenChange={(next, { reason }) => !next && close(reason === "escape-key")}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={anchor}
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup aria-label="Comment" finalFocus={false} className="w-[min(var(--available-width),24rem)] outline-none">
            <CommentComposer
              autoFocus
              extension={extension}
              placeholder={placeholder}
              onSend={(comment) => {
                if (view) onSend(view, comment);
                close(true);
              }}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
