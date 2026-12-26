// notion's copy of registry/comment-composer.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { composer, type SentMessage } from "@editor-components/composer";
import type { Composer } from "@editor-components/composer/react";
import { type Extension, isDOMElement, phrases } from "@editor-components/core";
import { type DocRange, Editor, rangeAnchor, useEditorState, useEditorView, usePhrase, type VirtualAnchor } from "@editor-components/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useEffect, useMemo } from "react";
import { message, MessageComposer, type MessageComposerProps, useComposer } from "@/registry/styles/notion/message-composer";
import { EditorPopoverContent, type EditorPopoverContentProps, useFinalFocus } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * A comment box's editor: a message box where ⌘Enter sends and Enter starts a line, made once
 * (`const comment = commentComposer()`, outside the component) for `<Editor.Root extensions={comment}>`. Pass your own (`[composer(),
 * message()]` for Enter to send) to change its keys or what it takes.
 */
export const commentComposer = (): Extension => [composer(), composer.sendOnModEnter(), composer.newLineOnEnter(), message()];

/**
 * The editor's phrases, for a box's editor inside it (`[commentComposer(), useEditorPhrases()]`),
 * so the box speaks the page's language: its own editor reads only its own extension.
 */
export function useEditorPhrases(): Extension {
  const records = useEditorState((state) => phrases.get(state));
  return useMemo(() => [...records.map((record) => phrases.of(record))], [records]);
}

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
  const { editing } = useComposer();
  const say = usePhrase();
  return (
    <MessageComposer.Send className="in-data-editing:w-auto in-data-editing:px-2.5 in-data-editing:font-medium in-data-editing:text-xs">
      {editing ? say("Save") : undefined}
    </MessageComposer.Send>
  );
}

/**
 * A comment box for an issue or a page, inside an editor of yours as `MessageComposer` is
 * (`<Editor.Root extensions={comment}>`): `MessageComposer`'s parts in a comment's
 * arrangement, the text, then its actions, Cancel and send at the end. Menus open below the line, and
 * with `editing` and the comment as the editor's `defaultContent` it has Cancel and Save, and Escape
 * cancels.
 */
export function CommentComposer({
  menuSide = "bottom",
  attached,
  actions,
  autoFocus,
  leading,
  layout = "stacked",
  className,
  children,
  ...props
}: CommentComposerProps) {
  const end = (
    <MessageComposer.End className={cn("gap-1", layout === "row" && "self-end")}>
      {actions}
      <MessageComposer.Cancel />
      <CommentSend />
    </MessageComposer.End>
  );
  return (
    <MessageComposer menuSide={menuSide} data-layout={layout} className={cn(layout === "row" && "flex-row flex-wrap items-end", className)} {...props}>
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
}

/**
 * A comment sent on the selection, the text it is on still selected in `view`: anchor a thread to it
 * (`comments.add`). The selection then ends at the text's end.
 */
export type CommentHandler = (view: EditorView, comment: SentMessage) => unknown;

export interface CommentPopoverProps
  extends Pick<CommentComposerProps, "layout" | "leading" | "actions" | "children">,
    Omit<EditorPopoverContentProps, "children" | "anchor" | "onSend"> {
  /** Open, under the selection. */
  open: boolean;
  /** Asks to close it: after a send, Escape or a click away. */
  onOpenChange: (open: boolean) => void;
  /** Gets the comment, the text it is on still selected. */
  onSend: CommentHandler;
  /** The empty box's hint. Default "Add a comment…". */
  placeholder?: string | undefined;
}

/**
 * The selection from the start of the text column, its top-level block's edge, down to the foot of
 * the paragraph it ends in: a box that lines up with its start sits under the text, not under
 * wherever the selection began, and covers none of the paragraph's lines.
 */
function columnAnchor(view: EditorView, range: DocRange): VirtualAnchor {
  const lines = rangeAnchor(view, range);
  return {
    contextElement: lines.contextElement,
    getBoundingClientRect: () => {
      const rect = lines.getBoundingClientRect();
      if (view.isDestroyed) return rect;
      const { doc } = view.state;
      const $from = doc.resolve(Math.min(range.from, doc.content.size));
      const $to = doc.resolve(Math.min(range.to, doc.content.size));
      const block = $from.depth > 0 ? view.nodeDOM($from.before(1)) : null;
      const paragraph = $to.depth > 0 ? view.nodeDOM($to.before()) : null;
      if (!isDOMElement(block)) return rect;
      const column = block.getBoundingClientRect();
      const bottom = isDOMElement(paragraph) ? Math.max(rect.bottom, paragraph.getBoundingClientRect().bottom) : rect.bottom;
      return getComputedStyle(block).direction === "rtl"
        ? new DOMRect(rect.left, rect.top, column.right - rect.left, bottom - rect.top)
        : new DOMRect(column.left, rect.top, rect.right - column.left, bottom - rect.top);
    },
  };
}

/**
 * A comment box in a popover under the editor's selection. It takes focus as it opens, so what is
 * typed next is the comment, and the selected text is drawn as commented. Enter sends and
 * Shift+Enter starts a line; a send or Escape closes it and puts focus back in the text, and a click
 * away closes it and leaves focus where the click put it. `layout`, `leading`, `actions` and
 * `children` (its menus) are `CommentComposer`'s; the rest go to `EditorPopoverContent`, which lines
 * up with the text column's start (`align`) 8px under the selection's paragraph (`sideOffset`), 24rem wide, kept
 * inside the text (`collisionBoundary`).
 */
export function CommentPopover({
  open,
  onOpenChange,
  onSend,
  placeholder,
  align = "start",
  sideOffset = 8,
  className,
  layout,
  leading,
  actions,
  children,
  ...props
}: CommentPopoverProps) {
  const finalFocus = useFinalFocus();
  const view = useEditorView();
  const say = usePhrase();
  const words = useEditorPhrases();
  // In the page's words; the box's editor reads it as it mounts, each time the popover opens.
  const extension = useMemo(() => [composer(), message(), words], [words]);
  const anchor = useMemo(() => (open && view ? columnAnchor(view, view.state.selection) : null), [open, view]);
  // The text the comment is on is drawn as commented while the box is open.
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
    <Popover open={open} onOpenChange={(next, { reason }) => !next && close(reason === "escape-key")}>
      <EditorPopoverContent
        data-slot="comment-popover"
        aria-label={say("Comment")}
        anchor={anchor}
        side="bottom"
        align={align}
        sideOffset={sideOffset}
        // kept over the text, as a comment belongs to it: a short selection near the edge shifts it in
        collisionBoundary={view?.dom ?? "clipping-ancestors"}
        collisionPadding={8}
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        finalFocus={finalFocus}
        // Your popover's surface gives way to the box's own: no fill, ring, padding or motion of its own.
        className={cn(
          "block gap-0 rounded-none bg-transparent p-0 text-inherit text-[length:inherit] shadow-none ring-0 outline-none data-open:animate-none data-closed:animate-none w-[min(var(--available-width),_470px)] [--text-inset:0px] [--block-room:0px] [--list-indent:--spacing(8)] [--checkbox-gap:--spacing(3)]",
          className,
        )}
        {...props}
      >
        <Editor.Root extensions={extension}>
          <CommentComposer
            autoFocus
            placeholder={placeholder ?? say("Add a comment…")}
            layout={layout}
            leading={leading}
            actions={actions}
            onSend={(comment) => {
              if (view) {
                onSend(view, comment);
                view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.selection.to)));
              }
              close(true);
            }}
          >
            {children}
          </CommentComposer>
        </Editor.Root>
      </EditorPopoverContent>
    </Popover>
  );
}
