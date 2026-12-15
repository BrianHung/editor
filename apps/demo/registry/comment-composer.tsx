"use client";

import { Popover } from "@base-ui/react/popover";
import { defineComposer, type SentMessage, newLineOnEnter, newLineOnShiftEnter, sendOnEnter, sendOnModEnter } from "@editor-components/composer";
import { type Composer, ComposerLabels } from "@editor-components/composer/react";
import { type Extension, union } from "@editor-components/core";
import { Editor, rangeAnchor, useEditorView, usePortalContainer } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentRef, forwardRef, type ReactNode, useContext, useMemo, useState } from "react";
import { defineMessage, MessageComposer, type MessageComposerProps, useComposer } from "@/components/message-composer";

/**
 * A comment box's editor: a message box where ⌘Enter sends and Enter starts a line, made once
 * (`const comment = defineCommentComposer()`, outside the component) for `<Editor.Root extension={comment}>`. Pass your own (`union(defineComposer(),
 * defineMessage())` for Enter to send) to change its keys or what it takes.
 */
export const defineCommentComposer = (): Extension => union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage());

export interface CommentComposerProps extends MessageComposerProps {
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
 * A comment box for an issue or a page, inside an editor of yours as `MessageComposer` is
 * (`<Editor.Root extension={comment}>`): `MessageComposer`'s parts in a comment's
 * arrangement, the text, then its actions, Cancel and send at the end. Menus open below the line, and
 * with `editing` and the comment as the editor's `defaultContent` it has Cancel and Save, and Escape
 * cancels.
 */
export const CommentComposer = forwardRef<ComponentRef<typeof MessageComposer>, CommentComposerProps>(function CommentComposer(
  { menuSide = "bottom", attached, actions, autoFocus, children, ...props },
  ref,
) {
  return (
    <MessageComposer ref={ref} menuSide={menuSide} {...props}>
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
  );
});

/** A comment sent on the selection, the text it is on still selected in `view`: anchor a thread to it (`addComment`). */
export type CommentHandler = (view: EditorView, comment: SentMessage) => unknown;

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
            <Editor.Root extension={extension}>
              <CommentComposer
                autoFocus
                placeholder={placeholder}
                onSend={(comment) => {
                  if (view) onSend(view, comment);
                  close(true);
                }}
              />
            </Editor.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
