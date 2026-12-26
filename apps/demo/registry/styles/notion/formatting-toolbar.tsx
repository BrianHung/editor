// notion's copy of registry/formatting-toolbar.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { Popover } from "@base-ui/react/popover";
import { Command, modeOf, Prec } from "@editor-components/core";
import type { Palette } from "@editor-components/extensions/color";
import { useEditorState, useEditorView, useEffectListener, useExtension, usePhrase } from "@editor-components/react";
import { type BubblePlacement, Toolbar, useBubbleMenu } from "@editor-components/toolbar/react";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { bubbleMenu } from "@editor-components/toolbar";
import { type ComponentProps, Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import { listTypes } from "@/components/ui/block-types";
import { ColorMenu } from "@/registry/styles/notion/color-menu";
import { EditorPositioner, useFinalFocus } from "@/components/ui/editor-popover";
import { EditorTooltip } from "@/registry/styles/notion/editor-tooltip";
import { EditorIcons } from "@/lib/editor-icons";
import {
  BlockTypeButton,
  ClearFormattingButton,
  CodeBlockButton,
  EquationButton,
  HighlightButton,
  LinkButton,
  MarkButtons,
  markItems,
  QuoteButton,
  ToolbarSeparator,
  toolbarButton,
  toolbarIcon,
} from "@/registry/styles/notion/toolbar-buttons";
import { type FormattingToolbarItem, formattingToolbarLayout } from "@/registry/styles/notion/formatting-toolbar-layout";
import { BlockItem, BlockMenu, BubblePartProvider, MarkItem, ToolbarMenu, useBubblePart } from "@/registry/styles/notion/toolbar-menus";
import { EditorMenuSeparator } from "@/registry/styles/notion/editor-menu";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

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
  markItems,
  QuoteButton,
  ToolbarSeparator,
  toolbarButton,
} from "@/registry/styles/notion/toolbar-buttons";
export { type FormattingToolbarItem, type FormattingToolbarLayout, formattingToolbarLayout } from "@/registry/styles/notion/formatting-toolbar-layout";
export { BlockItem, BlockMenu, type BlockMenuProps, MarkItem, ToolbarMenu, useBubblePart } from "@/registry/styles/notion/toolbar-menus";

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
        {open ? <EditorIcons.chevronLeft className="size-3.5" /> : <EditorIcons.textFormat className={toolbarIcon} />}
      </Toolbar.Button>
    </EditorTooltip>
  );
  return (
    // Narrower than its buttons, on a phone, the row scrolls rather than run under what follows it.
    <Toolbar.Root
      data-slot="formatting-toolbar"
      aria-label={say("Formatting")}
      className={cn("flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] *:flex-none", className)}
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
   * Over the selection, centred (`above`), after it (`after`), or `beside` the text column where it
   * fits (`useBubbleMenu`'s `placement`). On a phone it docks at the foot of the screen, above the keyboard,
   * whichever. Default the layout's (formatting-toolbar-layout), `above`.
   */
  placement?: BubblePlacement | undefined;
  /** How far from the selection, or beside the column from it, in pixels. Default 16 after and beside, 8 above. */
  offset?: number | undefined;
  /**
   * How long the selection rests, in milliseconds, before the toolbar opens, so a selection still
   * being made (Shift+Arrow, a drag) shows nothing. Alt+F10 opens it at once. Default the layout's, 220.
   */
  settle?: number | undefined;
  /**
   * The buttons, in groups with a line between them, by name (`FormattingToolbarItem`): `["strong",
   * "em"], ["link"]`. Default the layout's. Not read when you give `children`.
   */
  items?: FormattingToolbarItem[][] | undefined;
  /** The marks a `"marks"` item offers, in order; those the schema lacks are left out. */
  marks?: string[] | undefined;
  /** Opens your link popover for the selection (`linkPopover.openEditor` from `@editor-components/link-popover`). The button shows when this is set and the schema has links. */
  onLink?: ((view: EditorView) => void) | undefined;
  /**
   * Comments on the selection: anchor a thread to it (`comments.add` from `@editor-components/comments`)
   * and open your composer. The Comment button shows when this is set, in the comment mode too.
   */
  onComment?: ((view: EditorView) => void) | undefined;
  /** Your actions, where the layout puts `actions`: comment, Ask AI. */
  actions?: ReactNode | undefined;
  /** The colors the color menu offers. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Your own buttons instead of the layout's: `BlockMenu`, `MarkButtons`, `LinkButton`, in any order. */
  children?: ReactNode | undefined;
}

/** Comment on the selection, ⌘⇧M: `BubbleToolbar`'s `onComment`. Move it with `commentOnSelection.keys(keys)`. */
export const commentOnSelection = Command.define({ name: "commentOnSelection", keys: ["Mod-Shift-m"], prec: Prec.default });

/**
 * A toolbar for selected text, in a Base UI popover over the selection once it rests: its buttons in
 * the groups the layout gives (formatting-toolbar-layout, or `items`), "Turn into", the marks, a
 * link, color, quote and code block, a list menu, and your actions by default. It offers only what
 * the editor's schema has. In the comment mode it shows only your actions. From the text, Alt+F10
 * moves focus into it, the arrows move along it, and Escape goes back. `useBubbleMenu` adds
 * `bubbleMenu` while mounted.
 *
 * It is Base UI's positioner rather than `EditorPopoverContent`: it hides while the selection is
 * scrolled out of its box, by the positioner's `data-anchor-hidden`, which only the positioner has.
 */
export function BubbleToolbar({ className, ...props }: BubbleToolbarProps) {
  const onComment = useRef(props.onComment);
  useLayoutEffect(() => {
    onComment.current = props.onComment;
  });
  const keys = useMemo(
    () =>
      commentOnSelection.handler.of((state, _, view) => {
        if (state.selection.empty || !view || !onComment.current) return false;
        onComment.current(view);
        return true;
      }),
    [],
  );
  useExtension(keys);
  return <Bubble data-slot="formatting-toolbar-bubble" className={className} {...props} />;
}

/**
 * Whether a toolbar that may show, `open`, shows: once the selection, `at`, has rested for `ms`, and
 * then until it may not, however the selection moves. `now` shows it at once.
 */
function useSettled(open: boolean, at: unknown, ms: number): [shown: boolean, now: () => void] {
  const [settled, setSettled] = useState(false);
  if (!open && settled) setSettled(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new place for the selection starts the wait again.
  useEffect(() => {
    if (!open || settled || ms <= 0) return;
    const timer = setTimeout(() => setSettled(true), ms);
    return () => clearTimeout(timer);
  }, [open, settled, at, ms]);
  return [open && (settled || ms <= 0), useCallback(() => setSettled(true), [])];
}

const FIRST_BUTTON = "button:not([aria-disabled=true]):not(:disabled)";

function Bubble({
  className,
  placement = formattingToolbarLayout.placement,
  offset,
  settle = formattingToolbarLayout.settle,
  items = formattingToolbarLayout.groups,
  marks,
  onLink,
  onComment,
  actions,
  palette,
  children,
  ...props
}: BubbleToolbarProps) {
  const finalFocus = useFinalFocus();
  const { open: shown, anchor, position: placed, popupProps, partProps } = useBubbleMenu({ placement, offset });
  // In the comment mode only Comment and your actions show, as formatting would edit; with neither, nothing does.
  const commenting = useEditorState(modeOf) === "comment";
  const [open, showNow] = useSettled(shown && (!commenting || !!actions || !!onComment), anchor, settle);
  // Alt+F10 before the selection has rested opens it at once, and focus goes in once it is there.
  const focusOnOpen = useRef(false);
  useEffectListener(bubbleMenu.focusRequested, () => {
    if (open) return;
    focusOnOpen.current = true;
    showNow();
  });
  const focusIn = useCallback((node: HTMLElement | null) => {
    if (!node || !focusOnOpen.current) return;
    focusOnOpen.current = false;
    node.querySelector<HTMLElement>(FIRST_BUTTON)?.focus();
  }, []);
  const { hidesWithAnchor, ...position } = placed;
  const popupRef = useMergedDOMRefs(popupProps.ref ?? null, focusIn ?? null);
  const say = usePhrase();
  return (
    <Popover.Root open={open}>
      <EditorPositioner
        parts={Popover}
        {...position}
        // Shifted along the line to stay on screen, a row after the selection near the edge of a
        // phone keeps the screen's width, rather than the sliver left after the selection.
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        className={cn(hidesWithAnchor && "data-anchor-hidden:invisible")}
      >
        <Popover.Popup
          {...popupProps}
          ref={popupRef}
          initialFocus={false}
          finalFocus={finalFocus}
          role="presentation"
          // Appears at once, as a style can fade it in; goes at once.
          className="origin-(--transform-origin) font-sans outline-none [transition-property:opacity,scale] ease-[ease] data-starting-style:opacity-0 motion-reduce:transition-none [transition-delay:30ms] duration-100 data-starting-style:[scale:0.98] cn-formatting-toolbar-popup"
        >
          {/* No wider than the room beside the selection: on a phone the buttons scroll, fading at the ends. */}
          <Toolbar.Root
            aria-label={say("Formatting")}
            {...props}
            className={cn(
              "editor-scroll-fade flex max-w-(--available-width) items-center gap-0.5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] *:flex-none bg-popover text-popover-foreground rounded-[14px] border-0 border-accent dark:border-orange-50/8.5 p-2 shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] cn-formatting-toolbar-root",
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
                (children ?? <LayoutButtons groups={items} marks={marks} onLink={onLink} onComment={onComment} actions={actions} palette={palette} />)
              )}
            </BubblePartProvider>
          </Toolbar.Root>
        </Popover.Popup>
      </EditorPositioner>
    </Popover.Root>
  );
}

type ItemProps = Pick<BubbleToolbarProps, "marks" | "onLink" | "onComment" | "actions" | "palette">;

/** Whether an item has what it needs from the host: a link its `onLink`, Comment its `onComment`, `actions` some. */
const given = (item: FormattingToolbarItem, { onLink, onComment, actions }: ItemProps) =>
  item === "link" ? !!onLink : item === "comment" ? !!onComment : item === "actions" ? !!actions : true;

/** The layout's groups of buttons, a line between each two that show. */
function LayoutButtons({ groups, ...props }: ItemProps & { groups: FormattingToolbarItem[][] }) {
  const shown = groups.map((group) => group.filter((item) => given(item, props))).filter((group) => group.length);
  return shown.map((group, i) => (
    <Fragment key={group.join(" ")}>
      {i > 0 && <ToolbarSeparator />}
      {group.length === 1 ? (
        <Item item={group[0] ?? ""} {...props} />
      ) : (
        <Toolbar.Group className="cn-formatting-toolbar-group flex items-center gap-0.5">
          {group.map((item) => (
            <Item key={item} item={item} {...props} />
          ))}
        </Toolbar.Group>
      )}
    </Fragment>
  ));
}

/** One button of the layout, by name. */
function Item({ item, marks, onLink, onComment, actions, palette }: ItemProps & { item: FormattingToolbarItem }) {
  const partProps = useBubblePart();
  const say = usePhrase();
  switch (item) {
    case "turn-into":
      return (
        <BlockMenu
          label={say("Turn into")}
          trigger={(current) => <span className="cn-formatting-toolbar-default-buttons px-0.5 text-sm">{current?.label ?? "Aa"}</span>}
        />
      );
    case "text-style":
      return <BlockMenu label={say("Text style")} trigger={() => <span className="cn-formatting-toolbar-text-style px-0.5 text-sm">Aa</span>} />;
    case "block-type":
      return (
        <BlockMenu
          label={say("Turn into")}
          trigger={(current) =>
            current?.icon && current.type.id !== "text" ? <current.icon className={toolbarIcon} /> : <EditorIcons.paragraph className={toolbarIcon} />
          }
        />
      );
    case "more":
      return (
        <ToolbarMenu>
          <MarkItem mark="underline" />
          <MarkItem mark="strike" />
          <EditorMenuSeparator />
          <BlockItem id="quote" />
          <BlockItem id="code" label={say("Code block")} />
        </ToolbarMenu>
      );
    case "list":
      return (
        <BlockMenu
          label={say("List")}
          ids={listTypes}
          trigger={(current) => (current?.icon ? <current.icon className={toolbarIcon} /> : <EditorIcons.bulletList className={toolbarIcon} />)}
        />
      );
    case "marks":
      return <MarkButtons marks={marks} />;
    case "link":
      return onLink ? <LinkButton onLink={onLink} /> : null;
    case "equation":
      return <EquationButton />;
    case "color":
      return <ColorMenu palette={palette} className={toolbarButton} partProps={partProps} />;
    case "clear":
      return <ClearFormattingButton />;
    case "quote":
      return <QuoteButton />;
    case "code-block":
      return <CodeBlockButton />;
    case "highlight":
      return <HighlightButton />;
    case "comment":
      return onComment ? <CommentButton onComment={onComment} /> : null;
    case "actions":
      return actions;
    default:
      return markItems([item]).length ? <MarkButtons marks={[item]} /> : <BlockTypeButton id={item} />;
  }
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
