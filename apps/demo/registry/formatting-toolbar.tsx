"use client";

import { Popover } from "@base-ui/react/popover";
import { Command, Prec } from "@editor-components/core";
import type { Palette } from "@editor-components/extensions/color";
import { useEditorState, useEditorView, useExtension, useLatest, useMergedRef, useMode, usePhrase, usePortalContainer } from "@editor-components/react";
import { bubbleMenuOf, bubbleMenu } from "@editor-components/toolbar";
import { type BubblePlacement, Toolbar, useBubbleMenu, useBubblePlacement } from "@editor-components/toolbar/react";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type ReactNode, useEffect, useMemo, useState } from "react";
import { listTypes } from "@/components/ui/block-types";
import { ColorMenu } from "@/components/ui/color-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { EditorIcons } from "@/lib/editor-icons";
import {
  ClearFormattingButton,
  CodeBlockButton,
  EquationButton,
  LinkButton,
  MarkButtons,
  QuoteButton,
  ToolbarSeparator,
  toolbarButton,
  toolbarIcon,
} from "@/components/ui/toolbar-buttons";
import { BlockMenu, BubblePartProvider, useBubblePart } from "@/components/ui/toolbar-menus";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export { commandOf, useRunnable } from "@/components/ui/block-types";
export {
  BlockTypeButton,
  type BlockTypeButtonProps,
  ClearFormattingButton,
  CodeBlockButton,
  EquationButton,
  HighlightButton,
  LinkButton,
  ListButtons,
  MarkButtons,
  type MarkType,
  markTypes,
  QuoteButton,
  ToolbarSeparator,
  toolbarButton,
} from "@/components/ui/toolbar-buttons";
export { BlockItem, BlockMenu, type BlockMenuProps, MarkItem, ToolbarMenu, useBubblePart } from "@/components/ui/toolbar-menus";

export interface FormattingToolbarProps extends Omit<ComponentProps<typeof Toolbar.Root>, "children"> {
  /**
   * Your own buttons instead of the default row: `MarkButtons`, `ListButtons`, `BlockTypeButton`,
   * `LinkButton`, `ColorMenu` and the rest, in any order. Leave `ColorMenu` out for a row without color.
   */
  children?: ReactNode | undefined;
  /**
   * The marks the default row offers, in order; those the schema lacks are left out. A link is
   * `LinkButton`, not a mark here. Not read when you give `children`: give `MarkButtons` its own
   * `marks`. Default bold, italic, underline, strikethrough and code.
   */
  marks?: string[] | undefined;
  /**
   * The colors the default row's color menu offers. Not read when you give `children`: give
   * `ColorMenu` its own `palette`. Default `palette` from color-palette.
   */
  palette?: Palette | undefined;
  /**
   * Folded behind a toggle, as a chat box's formatting is: the toggle ("Show formatting", `Aa`) unfolds
   * the row in its place, and the row ends with one that folds it again. It unfolds by itself once
   * the text is formatted, a mark typed (`*bold*`) or a list started.
   */
  collapsible?: boolean | undefined;
}

/** Whether the text is formatted: a mark on some of it, or a block other than a paragraph. For a message's few lines. */
const formatted = (state: EditorState) => {
  let found = false;
  state.doc.descendants((node) => {
    if (node.marks.length || (node.isBlock && node.type.name !== "paragraph")) found = true;
    return !found;
  });
  return found;
};

/** A formatting row, for above a message box or anywhere: the marks, then color when the editor has it, or the buttons you give it. */
export function FormattingToolbar({ className, children, marks, palette, collapsible = false, ...props }: FormattingToolbarProps) {
  const [open, setOpen] = useState(!collapsible);
  const unfold = useEditorState((state) => collapsible && formatted(state));
  const say = usePhrase();
  useEffect(() => {
    if (unfold) setOpen(true);
  }, [unfold]);
  const fold = collapsible && (
    <EditorTooltip label={say(open ? "Hide formatting" : "Show formatting")}>
      <Toolbar.Button
        render={<Button variant="ghost" />}
        aria-label={say(open ? "Hide formatting" : "Show formatting")}
        aria-expanded={open}
        data-slot="formatting-toolbar-toggle"
        className={toolbarButton}
        command={() => true}
        onClick={() => setOpen(!open)}
      >
        {open ? <EditorIcons.chevronLeft className="size-(--editor-icon-size-sm)" /> : <EditorIcons.text className={toolbarIcon} />}
      </Toolbar.Button>
    </EditorTooltip>
  );
  return (
    // Narrower than its buttons, on a phone, the row scrolls rather than run under what follows it.
    <Toolbar.Root
      data-slot="formatting-toolbar"
      aria-label={say("Formatting")}
      className={cn("flex min-w-0 items-center gap-(--editor-toolbar-gap) overflow-x-auto [scrollbar-width:none] *:flex-none", className)}
      {...props}
    >
      {open &&
        (children ?? (
          <>
            <MarkButtons marks={marks} />
            <ColorMenu palette={palette} className={toolbarButton} />
          </>
        ))}
      {fold}
    </Toolbar.Root>
  );
}

export interface BubbleToolbarProps extends Omit<ComponentProps<typeof Toolbar.Root>, "children"> {
  /**
   * After the selection (the default), over it (`above`), or `beside` the text column where it fits
   * (`useBubblePlacement`). On a phone it docks at the foot of the screen, above the keyboard, whichever.
   */
  placement?: BubblePlacement | undefined;
  /** How far from the selection, or beside the column from it, in pixels. Default 16 after and beside, 8 above. */
  offset?: number | undefined;
  /** The marks to offer, in order; those the schema lacks are left out. */
  marks?: string[] | undefined;
  /** Opens your link popover for the selection (`linkPopover.openEditor` from `@editor-components/link-popover`). The button shows when this is set and the schema has links. */
  onLink?: ((view: EditorView) => void) | undefined;
  /**
   * Comments on the selection: anchor a thread to it (`comments.add` from `@editor-components/comments`)
   * and open your composer. The Comment button shows when this is set, in the comment mode too.
   */
  onComment?: ((view: EditorView) => void) | undefined;
  /** Your actions after the formatting: comment, Ask AI. */
  actions?: ReactNode | undefined;
  /** The colors the color menu offers. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Your own buttons instead of the default row: `BlockMenu`, `MarkButtons`, `LinkButton`, in any order. */
  children?: ReactNode | undefined;
}

const extension = bubbleMenu();

/** Comment on the selection, ⌘⇧M: `BubbleToolbar`'s `onComment`. Move it with `commentOnSelection.keys(keys)`. */
export const commentOnSelection = Command.define({ name: "commentOnSelection", keys: ["Mod-Shift-m"], prec: Prec.default });

/**
 * A toolbar for selected text, in a Base UI popover after the selection: "Turn into", the marks, a link, color,
 * quote and code block, a list menu, and your actions. It offers only what the editor's schema
 * has. In the comment mode it shows only your actions. From the text, Alt+F10 moves focus into it,
 * the arrows move along it, and Escape goes back. Adds `bubbleMenu` while mounted.
 *
 * It is Base UI's positioner rather than `EditorPopoverContent`: it hides while the selection is
 * scrolled out of its box, by the positioner's `data-anchor-hidden`, which only the positioner has.
 */
export function BubbleToolbar({ className, ...props }: BubbleToolbarProps) {
  useExtension(extension);
  const onComment = useLatest(props.onComment);
  const keys = useMemo(
    () =>
      commentOnSelection.handlers.of((state, _, view) => {
        if (state.selection.empty || !view || !onComment.current) return false;
        onComment.current(view);
        return true;
      }),
    [],
  );
  useExtension(keys);
  const ready = useEditorState((state) => bubbleMenuOf(state) !== null);
  return ready ? <Bubble data-slot="formatting-toolbar-bubble" className={className} {...props} /> : null;
}

function Bubble({ className, placement = "after", offset, marks, onLink, onComment, actions, palette, children, ...props }: BubbleToolbarProps) {
  const { open: shown, anchor, endAnchor, popupProps, partProps } = useBubbleMenu();
  // In the comment mode only Comment and your actions show, as formatting would edit; with neither, nothing does.
  const commenting = useMode() === "comment";
  const open = shown && (!commenting || !!actions || !!onComment);
  const container = usePortalContainer();
  const { ref, hidesWithAnchor, ...position } = useBubblePlacement({ open, anchor, endAnchor }, { placement, offset });
  const popupRef = useMergedRef(popupProps.ref, ref);
  const say = usePhrase();
  return (
    <Popover.Root open={open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          {...position}
          collisionPadding={8}
          // Shifted along the line to stay on screen, a row after the selection near the edge of a
          // phone keeps the screen's width, rather than the sliver left after the selection.
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className={cn("z-50", hidesWithAnchor && "data-anchor-hidden:invisible")}
        >
          <Popover.Popup
            {...popupProps}
            ref={popupRef}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            // Appears by the --editor-toolbar-duration, -delay, -easing and -scale tokens; goes at once.
            className="origin-(--transform-origin) font-editor outline-none transition-[opacity,scale] delay-(--editor-toolbar-delay) duration-(--editor-toolbar-duration) ease-(--editor-toolbar-easing) data-starting-style:scale-(--editor-toolbar-scale) data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            {/* No wider than the room beside the selection: on a phone the buttons scroll, fading at the ends. */}
            <Toolbar.Root
              aria-label={say("Formatting")}
              {...props}
              className={cn(
                "editor-scroll-fade flex max-w-(--available-width) items-center gap-(--editor-toolbar-gap) overflow-x-auto overflow-y-hidden [scrollbar-width:none] *:flex-none rounded-editor-toolbar border-(length:--editor-toolbar-border-width) border-editor-toolbar-border bg-editor-toolbar-background p-[var(--editor-toolbar-padding,var(--editor-menu-padding-block)_var(--editor-menu-padding-inline))] text-editor-menu-foreground shadow-editor-toolbar",
                className,
              )}
            >
              <BubblePartProvider value={partProps}>
                {commenting ? (
                  <>
                    {onComment && <CommentButton onComment={onComment} />}
                    {actions}
                  </>
                ) : (
                  (children ?? <DefaultButtons marks={marks} onLink={onLink} onComment={onComment} actions={actions} palette={palette} />)
                )}
              </BubblePartProvider>
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * The default row, with what Notion's toolbar offers: "Turn into", the marks, a link, an equation,
 * color and Clear formatting, then quote, code block and lists, then Comment and your actions.
 */
function DefaultButtons({ marks, onLink, onComment, actions, palette }: Pick<BubbleToolbarProps, "marks" | "onLink" | "onComment" | "actions" | "palette">) {
  const partProps = useBubblePart();
  const say = usePhrase();
  return (
    <>
      <BlockMenu
        label={say("Turn into")}
        trigger={(current) => <span className="px-0.5 text-(length:--editor-menu-font-size)">{current?.label ?? "Aa"}</span>}
      />
      <ToolbarSeparator />
      <Toolbar.Group aria-label={say("Text style")} className="flex items-center gap-(--editor-toolbar-gap)">
        <MarkButtons marks={marks} />
        {onLink && <LinkButton onLink={onLink} />}
        <EquationButton />
        <ColorMenu palette={palette} className={toolbarButton} partProps={partProps} />
        <ClearFormattingButton />
      </Toolbar.Group>
      <ToolbarSeparator />
      <Toolbar.Group aria-label={say("Blocks")} className="flex items-center gap-(--editor-toolbar-gap)">
        <QuoteButton />
        <CodeBlockButton />
        <BlockMenu
          label={say("List")}
          ids={listTypes}
          trigger={(current) => (current?.icon ? <current.icon className={toolbarIcon} /> : <EditorIcons.bulletList className={toolbarIcon} />)}
        />
      </Toolbar.Group>
      {(onComment || actions) && (
        <>
          <ToolbarSeparator />
          <Toolbar.Group aria-label={say("Actions")} className="flex items-center gap-(--editor-toolbar-gap)">
            {onComment && <CommentButton onComment={onComment} />}
            {actions}
          </Toolbar.Group>
        </>
      )}
    </>
  );
}

/** Comment: runs `onComment` for the selection, in the comment mode too. */
function CommentButton({ onComment }: { onComment: (view: EditorView) => void }) {
  const view = useEditorView();
  const selected = useEditorState((state) => !state.selection.empty);
  const say = usePhrase();
  return (
    <EditorTooltip label={say("Comment")} command={commentOnSelection}>
      <Toolbar.Button
        render={<Button variant="ghost" />}
        aria-label={say("Comment")}
        className={toolbarButton}
        // The host's callback is what it does, so it isn't judged as an edit the comment mode refuses.
        disabled={!selected}
        command={(state) => !state.selection.empty}
        onClick={(e) => {
          // The host's composer may take focus, so the text doesn't take it back.
          e.preventDefault();
          if (view) onComment(view);
        }}
      >
        <EditorIcons.comment className={toolbarIcon} />
      </Toolbar.Button>
    </EditorTooltip>
  );
}
