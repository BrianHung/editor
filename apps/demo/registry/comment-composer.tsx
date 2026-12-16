"use client";

import { Popover } from "@base-ui/react/popover";
import { defineComposer, type SentMessage, newLineOnEnter, newLineOnShiftEnter, sendOnEnter, sendOnModEnter } from "@editor-components/composer";
import { type Composer, ComposerLabels } from "@editor-components/composer/react";
import { type Extension, union } from "@editor-components/core";
import { Editor, rangeAnchor, useEditorView, usePortalContainer } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ComponentRef, forwardRef, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { defineMessage, MessageComposer, type MessageComposerProps, useComposer } from "@/components/message-composer";
import { scopedTokens } from "@/components/ui/editor-menu";
import { cn } from "@/lib/utils";

/** Tokens the popover can set for what is in it, as --editor-comment-popover-font-size: its box and text. */
const commentScope = scopedTokens(
  ["comment-popover"],
  [
    "font-size",
    "block-padding-block",
    "block-padding-inline",
    "composer-background",
    "composer-border",
    "composer-focus-border",
    "composer-radius",
    "composer-shadow",
    "composer-padding",
    "composer-gap",
    "composer-text-inset",
    "send-size",
    "send-icon-size",
    "send-background",
    "send-foreground",
    "send-disabled-background",
    "send-disabled-foreground",
    "menu-shadow",
    "menu-width",
    "menu-max-height",
    "menu-item-height",
  ],
);

/**
 * A comment box's editor: a message box where ⌘Enter sends and Enter starts a line, made once
 * (`const comment = defineCommentComposer()`, outside the component) for `<Editor.Root extension={comment}>`. Pass your own (`union(defineComposer(),
 * defineMessage())` for Enter to send) to change its keys or what it takes.
 */
export const defineCommentComposer = (): Extension => union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage());

export interface CommentComposerProps extends MessageComposerProps {
  /** Files attached, above the text. */
  attached?: ReactNode | undefined;
  /** Before send: attach, emoji. */
  actions?: ReactNode | undefined;
  /** Menus: `<MentionMenu sections={…} />` for people and pages. */
  children?: ReactNode | undefined;
  /** Focus the text as it mounts: the caret at the end (`true`), or the start (`"start"`). Read once. */
  autoFocus?: Composer.ContentProps["autoFocus"] | undefined;
  /** In the `row` layout, before the text on its first line: the writer's avatar. */
  leading?: ReactNode | undefined;
  /**
   * `stacked` (the default): the text, then a row of its actions, Cancel and send. `row`: one line,
   * `leading`, the text, then the actions and send; as the text grows, they stay on its last line.
   */
  layout?: "stacked" | "row" | undefined;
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
  { menuSide = "bottom", attached, actions, autoFocus, leading, layout = "stacked", className, children, ...props },
  ref,
) {
  const end = (
    <MessageComposer.End className={cn("gap-1", layout === "row" && "self-end")}>
      {actions}
      <MessageComposer.Cancel />
      <CommentSend />
    </MessageComposer.End>
  );
  return (
    <MessageComposer
      ref={ref}
      menuSide={menuSide}
      data-layout={layout}
      className={cn(layout === "row" && "flex-row flex-wrap items-end", className)}
      {...props}
    >
      {attached && <MessageComposer.Header className={cn(layout === "row" && "basis-full")}>{attached}</MessageComposer.Header>}
      {layout === "row" && leading && (
        <span data-slot="comment-composer-leading" className="flex h-lh flex-none items-center self-start">
          {leading}
        </span>
      )}
      <MessageComposer.Content autoFocus={autoFocus} className={cn(layout === "row" && "min-w-0 flex-1 self-center")} />
      {layout === "row" ? (
        end
      ) : (
        <MessageComposer.Footer>
          <MessageComposer.Start />
          {end}
        </MessageComposer.Footer>
      )}
      {children}
    </MessageComposer>
  );
});

/** A comment sent on the selection, the text it is on still selected in `view`: anchor a thread to it (`addComment`). */
export type CommentHandler = (view: EditorView, comment: SentMessage) => unknown;

export interface CommentPopoverProps extends Pick<CommentComposerProps, "layout" | "leading" | "actions" | "children"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSend: CommentHandler;
  placeholder?: string | undefined;
  /** Where the box lines up with the selection: its start (the default), its middle, or its end. */
  align?: "start" | "center" | "end" | undefined;
  /** How far below the selection the box is, in pixels. Default 8. */
  sideOffset?: number | undefined;
  /** The popup's class. Its width is --editor-comment-composer-width, 24rem unset, at most the room there is. */
  className?: string | undefined;
}

/**
 * A comment box in a popover under the editor's selection. It takes focus as it opens, so what is
 * typed next is the comment, and the selected text is drawn as commented. Enter sends and
 * Shift+Enter starts a line; a send or Escape closes it and puts focus back in the text, and a click
 * away closes it and leaves focus where the click put it. `layout`, `leading`, `actions` and
 * `children` (its menus) are `CommentComposer`'s.
 */
export function CommentPopover({
  open,
  onOpenChange,
  onSend,
  placeholder = "Add a comment…",
  align = "start",
  sideOffset = 8,
  className,
  layout,
  leading,
  actions,
  children,
}: CommentPopoverProps) {
  const view = useEditorView();
  const container = usePortalContainer();
  const [extension] = useState(() => union(defineComposer(), sendOnEnter(), newLineOnShiftEnter(), defineMessage()));
  const anchor = useMemo(() => (open && view ? rangeAnchor(view, view.state.selection) : null), [open, view]);
  // The text the comment is on is drawn as commented while the box is open (--editor-commenting-selection-*).
  useEffect(() => {
    if (!open || !view) return;
    const text = view.dom;
    text.setAttribute("data-commenting", "");
    return () => text.removeAttribute("data-commenting");
  }, [open, view]);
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
          align={align}
          sideOffset={sideOffset}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
          style={commentScope.outer}
        >
          <Popover.Popup
            aria-label="Comment"
            data-slot="comment-popover"
            style={commentScope.inner}
            finalFocus={false}
            className={cn("w-[min(var(--available-width),var(--editor-comment-composer-width,24rem))] outline-none", className)}
          >
            <Editor.Root extension={extension}>
              <CommentComposer
                autoFocus
                placeholder={placeholder}
                layout={layout}
                leading={leading}
                actions={actions}
                onSend={(comment) => {
                  if (view) onSend(view, comment);
                  close(true);
                }}
              >
                {children}
              </CommentComposer>
            </Editor.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
